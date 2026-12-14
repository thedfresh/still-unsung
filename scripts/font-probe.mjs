// Temporary (HSA-542): which font Chromium uses for the admin's text, and how wide a title is.
import { chromium } from "playwright-core";

const STACK = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";
const TEXT = "Friend of the Devil (with a long subtitle)";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(
  `<input id="t" style="font: 16px ${STACK}; width: 900px" value="${TEXT}">` +
    `<span id="s" style="font: 600 16px ${STACK}">${TEXT}</span>`,
);
const cdp = await page.context().newCDPSession(page);
await cdp.send("DOM.enable");
await cdp.send("CSS.enable");
const { root } = await cdp.send("DOM.getDocument");
for (const sel of ["#t", "#s"]) {
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: sel });
  const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
  const width = await page.$eval(sel, (el) => (el.tagName === "INPUT" ? el.scrollWidth : el.getBoundingClientRect().width));
  console.log(sel, JSON.stringify(fonts), "width", width);
}
await browser.close();
