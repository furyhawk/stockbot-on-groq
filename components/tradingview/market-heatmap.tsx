'use client'

import React, { useEffect, useRef, memo } from 'react'

export function MarketHeatmap({}) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const containerElement = container.current
    if (!containerElement) return

    const widgetElement = containerElement.querySelector(
      '.tradingview-widget-container__widget'
    ) as HTMLDivElement | null
    if (widgetElement) {
      widgetElement.innerHTML = ''
    }

    let script: HTMLScriptElement | null = null
    const timerId = window.setTimeout(() => {
      if (!containerElement.isConnected) return

      script = document.createElement('script')
      script.src =
        'https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js'
      script.type = 'text/javascript'
      script.async = true
      script.innerHTML = JSON.stringify({
        exchanges: [],
        dataSource: 'SPX500',
        grouping: 'sector',
        blockSize: 'market_cap_basic',
        blockColor: 'change',
        locale: 'en',
        symbolUrl: '',
        colorTheme: 'light',
        hasTopBar: false,
        isDataSetEnabled: false,
        isZoomEnabled: true,
        hasSymbolTooltip: true,
        isMonoSize: false,
        width: '100%',
        height: '100%'
      })

      containerElement.appendChild(script)
    }, 0)

    return () => {
      window.clearTimeout(timerId)
      if (script && containerElement.contains(script)) {
        containerElement.removeChild(script)
      }
      if (widgetElement) {
        widgetElement.innerHTML = ''
      }
    }
  }, [])

  return (
    <div style={{ height: '500px' }}>
      <div
        className="tradingview-widget-container"
        ref={container}
        style={{ height: '100%', width: '100%' }}
      >
        <div
          className="tradingview-widget-container__widget"
          style={{ height: 'calc(100% - 32px)', width: '100%' }}
        ></div>
        <div className="tradingview-widget-copyright">
          <a
            href="https://www.tradingview.com/"
            rel="noopener nofollow"
            target="_blank"
          >
            <span className="">Track all markets on TradingView</span>
          </a>
        </div>
      </div>
    </div>
  )
}

export default memo(MarketHeatmap)
