// Folds the sample build into one HTML file that opens anywhere.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../dist-sample/", import.meta.url);
const read = (path) => readFileSync(new URL(path, dir), "utf8");
const files = readdirSync(new URL("assets/", dir));
if (files.filter((f) => f.endsWith(".js")).length !== 1) throw new Error(`expected one script, found ${files}`);
const css = read(`assets/${files.find((f) => f.endsWith(".css"))}`);
const js = read(`assets/${files.find((f) => f.endsWith(".js"))}`).replaceAll("</script", "<\\/script");
const html = read("index.html")
  .replace(/^\s*<link[^>]*>\n/gm, "")
  .replace(/^\s*<script type="module".*<\/script>\n/m, "")
  .replace("</title>", `</title>
    <meta name="claude:search" content="A phone-first recipe box with sample recipes. Search by name, meal, food type or ingredients, change the portions and watch the amounts adjust, and add recipes from a photo, a website or by hand. White and cobalt blue with drawn plates of food." />`)
  .replace("</head>", () => `<style>${css}</style></head>`)
  .replace("</body>", () => `<script type="module">${js}</script></body>`);
writeFileSync(new URL("sample.html", dir), html);
