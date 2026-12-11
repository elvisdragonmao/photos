import { navigate } from "astro:transitions/client";

type Point = { x: number; y: number };
type Gesture = { at: number; point: Point; touch: boolean; multi: boolean };

class PhotoViewer extends HTMLElement {
	private cleanup?: () => void;

	connectedCallback() {
		const surface = this.querySelector<HTMLElement>(".photo-surface");
		const picture = surface?.querySelector("img");
		const controls = this.querySelector<HTMLElement>(".zoom-controls");
		const output = controls?.querySelector("output");
		const details = this.querySelector<HTMLElement>("#photo-details");
		const info = this.querySelector<HTMLButtonElement>(".toolbar [data-action=info]");
		if (!surface || !picture || !controls || !output || !details || !info) return;

		const naturalWidth = Number(picture.getAttribute("width"));
		const naturalHeight = Number(picture.getAttribute("height"));
		const abort = new AbortController();
		const options = { signal: abort.signal };
		const pointers = new Map<number, Point>();
		let zoom = 1,
			left = 0,
			top = 0,
			width = 0,
			height = 0;
		let animation: Animation | undefined;
		let gesture: Gesture | undefined;
		let pinch: (Point & { distance: number }) | undefined;
		let tap: { at: number; point: Point } | undefined;
		const clamp = (value: number, bound: number) => Math.min(bound, Math.max(-bound, value));
		const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
		const center = () => ({ x: surface.clientWidth / 2, y: surface.clientHeight / 2 });
		const point = (event: MouseEvent) => {
			const bounds = surface.getBoundingClientRect();
			return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
		};
		const display = (animated = false) => {
			left = clamp(left, Math.max(0, (width * zoom - surface.clientWidth) / 2));
			top = clamp(top, Math.max(0, (height * zoom - surface.clientHeight) / 2));
			const target = `translate(-50%, -50%) translate(${left}px,${top}px) scale(${zoom})`;
			const rendered = animated && !matchMedia("(prefers-reduced-motion: reduce)").matches ? getComputedStyle(picture).transform : undefined;
			animation?.cancel();
			animation = undefined;
			picture.style.transform = target;
			if (rendered && rendered !== "none") {
				const motion = picture.animate([{ transform: rendered }, { transform: target }], { duration: 330, easing: "cubic-bezier(.22,1,.36,1)" });
				animation = motion;
				motion.onfinish = () => {
					if (animation === motion) animation = undefined;
				};
			}
			surface.classList.toggle("zoomed", zoom > 1.001);
			controls.hidden = zoom <= 1.001;
			output.value = `${Math.round(zoom * 100)}%`;
		};
		const stopMotion = () => {
			if (!animation) return;
			const current = new DOMMatrixReadOnly(getComputedStyle(picture).transform);
			zoom = current.a;
			left = current.e + width / 2;
			top = current.f + height / 2;
			display();
		};
		const fitSize = () => {
			const lastWidth = width;
			const ratio = Math.min(surface.clientWidth / naturalWidth, surface.clientHeight / naturalHeight);
			width = naturalWidth * ratio;
			height = naturalHeight * ratio;
			if (lastWidth) {
				left *= width / lastWidth;
				top *= width / lastWidth;
			}
			picture.style.width = `${width}px`;
			picture.style.height = `${height}px`;
			display();
		};
		const setZoom = (value: number, anchor = center(), animated = false) => {
			const next = Math.min(5, Math.max(1, value));
			const middle = center();
			const factor = next / zoom;
			left = anchor.x - middle.x - (anchor.x - middle.x - left) * factor;
			top = anchor.y - middle.y - (anchor.y - middle.y - top) * factor;
			zoom = next;
			display(animated);
		};
		const reset = () => {
			zoom = 1;
			left = 0;
			top = 0;
			display(true);
		};
		const toggle = (at = center()) => (zoom > 1 ? reset() : setZoom(2, at, true));
		const setInfo = () => {
			const show = details.hidden;
			details.hidden = !show;
			info.setAttribute("aria-pressed", String(show));
			this.classList.toggle("details-closed", !show);
			if (!show && details.contains(document.activeElement)) info.focus();
		};
		const actions: Record<string, () => void> = {
			zoom: () => toggle(),
			info: setInfo,
			in: () => setZoom(zoom * 1.25, center(), true),
			out: () => setZoom(zoom / 1.25, center(), true),
			fit: reset
		};
		this.addEventListener(
			"click",
			event => {
				const button = (event.target as Element).closest<HTMLElement>("[data-action]");
				if (button?.dataset.action) actions[button.dataset.action]?.();
			},
			options
		);
		surface.addEventListener(
			"wheel",
			event => {
				event.preventDefault();
				stopMotion();
				const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1;
				setZoom(zoom * Math.exp(clamp(-event.deltaY * unit * 0.0025, 0.85)), point(event));
			},
			{ ...options, passive: false }
		);
		surface.addEventListener(
			"dblclick",
			event => {
				if (!tap || performance.now() - tap.at >= 500) toggle(point(event));
			},
			options
		);
		const measure = () => {
			const [a, b] = pointers.values();
			return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: distance(a, b) } : undefined;
		};
		surface.addEventListener(
			"pointerdown",
			event => {
				if (event.button !== 0) return;
				const at = point(event);
				pointers.set(event.pointerId, at);
				surface.setPointerCapture(event.pointerId);
				if (pointers.size === 1) gesture = { at: performance.now(), point: at, touch: event.pointerType === "touch", multi: false };
				if (pointers.size >= 2 && gesture) {
					stopMotion();
					gesture.multi = true;
					pinch = measure();
				}
				if (zoom > 1) surface.classList.add("moving");
			},
			options
		);
		surface.addEventListener(
			"pointermove",
			event => {
				const before = pointers.get(event.pointerId);
				if (!before) return;
				const at = point(event);
				pointers.set(event.pointerId, at);
				const current = measure();
				if (current && pinch && pinch.distance > 0) {
					setZoom((zoom * current.distance) / pinch.distance, pinch);
					left += current.x - pinch.x;
					top += current.y - pinch.y;
					display();
				} else if (!current && zoom > 1 && distance(at, before) > 0.1) {
					stopMotion();
					left += at.x - before.x;
					top += at.y - before.y;
					display();
				}
				pinch = current;
			},
			options
		);
		const finish = (event: PointerEvent) => {
			if (!pointers.delete(event.pointerId)) return;
			if (pointers.size < 2) pinch = undefined;
			if (pointers.size) return;
			surface.classList.remove("moving");
			if (!gesture?.touch || gesture.multi || event.type !== "pointerup") return;
			const at = point(event);
			const now = performance.now();
			if (distance(at, gesture.point) < 15 && now - gesture.at < 320) {
				if (tap && now - tap.at < 310 && distance(at, tap.point) < 32) toggle(at);
				tap = { at: now, point: at };
			} else if (zoom <= 1 && Math.abs(at.x - gesture.point.x) > 60 && Math.abs(at.x - gesture.point.x) > 1.65 * Math.abs(at.y - gesture.point.y)) {
				const url = at.x < gesture.point.x ? this.dataset.next : this.dataset.previous;
				if (url) void navigate(url);
			}
		};
		for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) surface.addEventListener(event, finish, options);
		document.addEventListener(
			"keydown",
			event => {
				if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof Element && event.target.closest("input,textarea,[contenteditable]"))) return;
				const url = event.key === "ArrowLeft" ? this.dataset.previous : event.key === "ArrowRight" ? this.dataset.next : undefined;
				if (url) {
					event.preventDefault();
					void navigate(url);
				} else if (event.key === "Escape") {
					if (zoom > 1) reset();
					else if (this.dataset.back) void navigate(this.dataset.back);
				} else if (event.key.toLowerCase() === "z") toggle();
				else if (event.key.toLowerCase() === "i") setInfo();
				else if (event.key === "0") reset();
				else if (event.key === "+" || event.key === "=") actions.in();
				else if (event.key === "-") actions.out();
			},
			options
		);
		const resize = new ResizeObserver(fitSize);
		surface.classList.add("ready");
		fitSize();
		resize.observe(surface);
		this.cleanup = () => {
			resize.disconnect();
			abort.abort();
			animation?.cancel();
		};
	}

	disconnectedCallback() {
		this.cleanup?.();
	}
}

if (!customElements.get("photo-viewer")) customElements.define("photo-viewer", PhotoViewer);
