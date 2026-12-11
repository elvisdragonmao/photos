import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from "astro:transitions/client";
import { routeId } from "./paths";

function route(url: URL) {
	const [group = "", segment] = url.pathname.split("/").filter(Boolean);
	return { group, id: routeId(segment) };
}

function pair(from: URL, to: URL) {
	const prev = route(from);
	const next = route(to);
	if (!prev.group && next.group === "events") {
		return [`a[data-cover][href="${CSS.escape(to.pathname)}"]`, ".event-hero[data-cover]", "cover"];
	}
	if (prev.group === "events" && !next.group) {
		return [".event-hero[data-cover]", `a[data-cover][href="${CSS.escape(from.pathname)}"]`, "cover"];
	}
	if (next.group === "photos" && next.id && ["events", "people"].includes(prev.group)) {
		return [`[data-photo="${next.id}"] img`, "[data-photo-frame]", "photo"];
	}
	if (prev.group === "photos" && prev.id && ["events", "people"].includes(next.group) && !document.querySelector(".photo-surface.zoomed")) {
		return ["[data-photo-frame]", `[data-photo="${prev.id}"] img`, "photo"];
	}
}

let pending: { from: string; to: string; selector: string; name: string } | undefined;

document.addEventListener("astro:before-preparation", (event: TransitionBeforePreparationEvent) => {
	document.querySelector("[data-morph]")?.removeAttribute("data-morph");
	pending = undefined;
	const targets = pair(event.from, event.to);
	if (!targets || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const [old, selector, name] = targets;
	const node = document.querySelector<HTMLElement>(old);
	const bounds = node?.getBoundingClientRect();
	if (!node || !bounds || bounds.bottom < 0 || bounds.top > innerHeight || !bounds.height) return;
	node.dataset.morph = name;
	pending = { from: event.from.href, to: event.to.href, selector, name };
});

document.addEventListener("astro:before-swap", (event: TransitionBeforeSwapEvent) => {
	if (!pending || pending.from !== event.from.href || pending.to !== event.to.href) return;
	const node = event.newDocument.querySelector<HTMLElement>(pending.selector);
	if (!node) return;
	const matched = pending;
	node.dataset.morph = matched.name;
	const cleanup = () => {
		if (pending !== matched) return;
		node.removeAttribute("data-morph");
		pending = undefined;
	};
	void event.viewTransition.finished.then(cleanup, cleanup);
});
