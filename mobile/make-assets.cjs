// Builds launcher-icon and splash source images from the web app's temple logo.
const sharp = require("sharp");
const fs = require("fs");
const svg = fs.readFileSync("../public/icon.svg", "utf8");
// Logo without the rounded background, for the adaptive-icon foreground
const glyph = svg.replace(/<rect width="512" height="512"[^>]*\/>/, "");
const bg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#072619"/><stop offset="0.55" stop-color="#0f4d3a"/><stop offset="1" stop-color="#17694f"/></linearGradient></defs><rect width="512" height="512" fill="url(#bg)"/></svg>`;
const full = svg.replace(/rx="112"/, "");
(async () => {
  await sharp(Buffer.from(full), { density: 300 }).resize(1024, 1024).png().toFile("assets/icon-only.png");
  await sharp(Buffer.from(bg), { density: 300 }).resize(1024, 1024).png().toFile("assets/icon-background.png");
  // foreground: logo shrunk into the adaptive-icon safe zone
  const fg = await sharp(Buffer.from(glyph), { density: 300 }).resize(620, 620).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fg, gravity: "center" }]).png().toFile("assets/icon-foreground.png");
  // splash: logo centred on maroon
  const logo = await sharp(Buffer.from(svg), { density: 300 }).resize(700, 700).png().toBuffer();
  for (const f of ["splash.png", "splash-dark.png"])
    await sharp({ create: { width: 2732, height: 2732, channels: 4, background: "#0f4d3a" } })
      .composite([{ input: logo, gravity: "center" }]).png().toFile("assets/" + f);
  console.log("assets ok");
})();
