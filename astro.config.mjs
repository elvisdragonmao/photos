import node from "@astrojs/node";
import { defineConfig, passthroughImageService } from "astro/config";

export default defineConfig({
	adapter: node({ mode: "standalone" }),
	output: "server",
	trailingSlash: "ignore",
	image: { service: passthroughImageService() },
	devToolbar: { enabled: false }
});
