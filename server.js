// server.js
const express = require("express");
const puppeteer = require("puppeteer");

const app = express();
const PORT = process.env.PORT || 3000;

// 👉 Serve static files (like index.html) from "public" folder
app.use(express.static("public"));

app.get("/api/rates", async (req, res) => {
  try {
    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();

    await page.goto("https://www.boc.lk/rates-tariff", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    // Extract Telegraphic / PFCA / BFCA table
    const rates = await page.evaluate(() => {
      const tables = Array.from(document.querySelectorAll("table"));
      let targetTable = null;

      for (const table of tables) {
        if (table.innerText.includes("Telegraphic / PFCA / BFCA")) {
          targetTable = table;
          break;
        }
      }

      if (!targetTable) return null;

      const rows = Array.from(targetTable.querySelectorAll("tr"));
      const data = {};

      rows.forEach((row, i) => {
        if (i === 0) return; // skip header
        const cols = row.querySelectorAll("td");
        if (cols.length >= 3) {
          const currency = cols[0].innerText.trim();
          const buy = cols[1].innerText.trim();
          const sell = cols[2].innerText.trim();

          const avg =
            (parseFloat(buy.replace(/,/g, "")) +
              parseFloat(sell.replace(/,/g, ""))) /
            2;

          data[currency] = {
            buy,
            sell,
            average: avg.toFixed(2),
          };
        }
      });

      return data;
    });

    await browser.close();

    if (!rates) {
      return res
        .status(500)
        .json({ error: "Failed to fetch rates", details: "No Telegraphic / PFCA / BFCA table found" });
    }

    res.json({
      source: "BOC",
      date: new Date().toISOString(),
      rates,
    });
  } catch (err) {
    console.error("❌ Error scraping rates:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch rates", details: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
