import { expect, it } from "vitest";
import { pageText, publicUrl, recipeData } from "../supabase/functions/extract-recipe/page.ts";

it("accepts public web addresses only", () => {
  expect(publicUrl("example.com/pie")?.href).toBe("https://example.com/pie");
  expect(publicUrl(" https://www.example.com/a?b=1 ")?.hostname).toBe("www.example.com");
  expect(publicUrl("/next", "https://example.com/a")?.href).toBe("https://example.com/next");
  for (const bad of ["", "pie", "ftp://example.com", "http://localhost", "http://127.0.0.1", "http://2130706433", "http://0x7f.1", "http://[::1]/", "http://169.254.169.254/x", "http://db.internal", "http://kong:8000", "https://a:b@example.com", "https://example.com:8080", "javascript:alert(1)"]) {
    expect(publicUrl(bad), bad).toBeNull();
  }
});
it("finds recipe data inside a graph, past a broken block", () => {
  const html = `<script type="application/ld+json">{oops</script>
    <script type='application/ld+json' class="x">{"@graph":[{"@type":"WebPage"},{"@type":["Recipe","NewsArticle"],"name":"Pie","recipeIngredient":["1 lb apples"],"recipeInstructions":"Bake"}]}</script>`;
  expect(JSON.parse(recipeData(html)!)).toMatchObject({ name: "Pie", recipeIngredient: ["1 lb apples"] });
  expect(recipeData("<p>No data</p>")).toBeNull();
});
it("turns a page into readable text", () =>
  expect(pageText("<nav>Menu</nav><h1>Pie &amp; cream</h1><script>x<y</script><ul><li>&frac12; cup&nbsp;sugar</li><li>1 egg</li></ul>")).toBe("Pie & cream\n½ cup sugar\n1 egg"));
