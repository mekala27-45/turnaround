import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BASE, collectErrors } from "./site";

test("Gatefold matches its source and independent interval oracle", () => {
  execFileSync(process.execPath, ["../gatefold/build.mjs", "--check"]);
  execFileSync(process.execPath, ["--test", "../gatefold/tests.mjs"]);
});

for (const width of [1360, 390, 320]) {
  test("Gatefold plan, arrival replay and CSV at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = collectErrors(page);
    await page.goto(BASE + "/gatefold.html");
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    await expect(page.locator("#served")).toHaveText("2,354");
    expect(await fits()).toBe(true);
    await expect(page.locator(".bay")).toHaveCount(6);
    await expect(page.locator(".bay[aria-pressed=true]")).toHaveText("A3 · SEA");
    await page.getByRole("button", {name:"First come"}).click();
    await expect(page.locator("#served")).toHaveText("2,035");
    await expect(page.locator("#stand")).toHaveText("Remote");
    await page.getByRole("button",{name:"Replay delays"}).click();
    await expect(page.locator("#served")).toHaveText("1,403");
    await page.locator('#manifest [data-flight="GF282"]').click();
    await expect(page.locator("#reason")).toContainText("busy");
    await page.locator("#clock").press("ArrowRight");
    await expect(page.locator("#now")).toHaveText("07:11");
    await page.locator("#remote").check();
    const pending = page.waitForEvent("download");
    await page.locator("#save").click();
    const contents = readFileSync(await (await pending).path(), "utf8").trim().split("\n");
    expect(contents).toHaveLength(21);
    expect(contents).toContain("GF282,ATL,430,470,153,0,Remote,conflict,frozen,4,5,431");
    await page.getByRole("button",{name:"Hindsight"}).click();
    await expect(page.locator("#served")).toHaveText("2,005");
    await page.locator("#risk").click();
    await expect(page.locator(".risklabel")).toHaveCount(4);
    await expect(page.locator("#chart")).toContainText("1,582 to 2,097");
    await page.keyboard.press("Escape");
    const upload = (text:string) => page.locator("#input").setInputFiles({
      name:"flights.csv",mimeType:"text/csv",buffer:Buffer.from(text),
    });
    await upload("invalid");
    await expect(page.locator("#problem")).toContainText("previous schedule");
    await expect(page.locator("#served")).toHaveText("2,005");
    await upload("id,to,start,end,pax,delay\nF1,SEA,400,425,120,0\nF2,SFO,430,500,110,0");
    await expect(page.locator("#served")).toHaveText("230");
    await page.locator("#gates").selectOption("1");
    await page.locator("#jump").click();
    await expect(page.locator("#flight")).toHaveText("F2");
    await expect(page.locator("#stand")).toHaveText("A1");
    await page.locator("#delay").press("ArrowRight");
    await page.locator("#apply").click();
    await expect(page.locator("#now")).toHaveText("07:11");
    expect(await fits()).toBe(true);
    expect(errors).toEqual([]);
  });
}
