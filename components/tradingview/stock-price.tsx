'use client'

import React, { useEffect, useRef, memo } from 'react'

export function StockPrice({ props: symbol }: { props: string }) {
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
        'https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js'
      script.type = 'text/javascript'
      script.async = true
      script.innerHTML = JSON.stringify({
        symbols: [[symbol]],
        chartOnly: false,
        width: '100%',
        height: '100%',
        locale: 'en',
        colorTheme: 'light',
        autosize: true,
        showVolume: false,
        showMA: false,
        hideDateRanges: false,
        hideMarketStatus: false,
        hideSymbolLogo: false,
        scalePosition: 'right',
        scaleMode: 'Normal',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, Trebuchet MS, Roboto, Ubuntu, sans-serif',
        fontSize: '10',
        noTimeScale: false,
        valuesTracking: '1',
        changeMode: 'price-and-percent',
        chartType: 'area',
        maLineColor: '#2962FF',
        maLineWidth: 1,
        maLength: 9,
        backgroundColor: 'rgba(255, 255, 255, 0)',
        lineWidth: 2,
        lineType: 0,
        dateRanges: ['1d|1', '1m|30', '3m|60', '12m|1D', '60m|1W', 'all|1M']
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
  }, [symbol])

  return (
    <div style={{ height: '500px' }}>
      <div className="tradingview-widget-container" ref={container}>
        <div className="tradingview-widget-container__widget"></div>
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

export default memo(StockPrice)
