# Market Breadth Monitor

A visual dashboard for S&P 500 sector participation and ETF price changes. Daily, week-to-date, month-to-date and year-to-date views, PNG and CSV exports.

**Public URL:** https://gamingmojo3-gif.github.io/market-breadth-monitor/

## Publish

1. Open Settings > Pages and choose GitHub Actions as the source.
2. Open Actions > Publish Market Breadth Monitor > Run workflow (refresh_data can be disabled on the first deployment to publish the supplied snapshot quickly).
3. The scheduled workflow attempts a refresh after market close each weekday; time depends on runner availability. The last successful deployment stays online when validation or retrieval fails.

The initial data is the supplied December 17, 2026 snapshot, with only daily figures available. Scheduled updates use Yahoo Finance via yfinance and current S&P 500 constituent classifications from lawcal. Data is delayed/end-of-session, not real-time market quotes, and coverage and provider availability can vary. Verify data-provider terms before broad redistribution. Local imports do not affect other visitors.
