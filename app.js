name: Publish Market Breadth Monitor

on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      refresh_data:
        description: Calculate a new market snapshot before publishing
        type: boolean
        default: true
  schedule:
    - cron: '30 22 * * 1-5'

permissions:
  contents: read

concurrency:
  group: market-breadth-pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: read
      pages: read
    steps:
      - uses: actions/checkout@v6
      - uses: actions/configure-pages@v5
      - name: Prepare website
        run: |
          mkdir -p _site
          cp index.html style.css app.js update_breadth.py breadth-snapshot.csv _site/
          if curl --fail --silent --show-error --max-time 20 https://gamingmojo3-gif.github.io/market-breadth-monitor/breadth-snapshot.csv -o /tmp/previous.csv; then
            if python validate_snapshot.py /tmp/previous.csv --allow-seed; then
              cp /tmp/previous.csv _site/breadth-snapshot.csv
            fi
          fi
      - uses: actions/setup-python@v6
        if: github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && inputs.refresh_data)
        with:
          python-version: '3.12'
      - name: Refresh after completed market session
        if: github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && inputs.refresh_data)
        run: |
          python -m pip install --disable-pip-version-check pandas yfinance tzdata
          python update_breadth.py --output /tmp/new-breadth.csv
          python validate_snapshot.py /tmp/new-breadth.csv --previous _site/breadth-snapshot.csv
          cp /tmp/new-breadth.csv _site/breadth-snapshot.csv
      - uses: actions/upload-pages-artifact@v5.0.0
        with:
          path: _site

  deploy:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 25
    permissions:
      pages: write
      id-token: write
      actions: read
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url || steps.retry1.outputs.page_url || steps.retry2.outputs.page_url }}
    steps:
      - name: Wait for uploaded artifact to be available
        run: sleep 20
      - name: Deploy website
        id: deployment
        uses: actions/deploy-pages@v5.0.1
        continue-on-error: true
      - name: Wait before retry
        if: steps.deployment.outcome == 'failure'
        run: sleep 30
      - name: Retry deployment
        id: retry1
        if: steps.deployment.outcome == 'failure'
        uses: actions/deploy-pages@v5.0.1
        continue-on-error: true
      - name: Wait before final retry
        if: steps.retry1.outcome == 'failure'
        run: sleep 60
      - name: Final deployment attempt
        id: retry2
        if: steps.retry1.outcome == 'failure'
        uses: actions/deploy-pages@v5.0.1
