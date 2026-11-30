'use client'

import * as React from 'react'
import { useRef, useEffect } from 'react'

export function TickerTape() {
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

    const timerId = window.setTimeout(() => {
      const script = document.createElement('script')
      script.src =
        'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js'
      script.async = true
      script.innerHTML = JSON.stringify({
        symbols: [
          {
            proName: 'FOREXCOM:SPXUSD',
            title: 'S&P 500 Index'
          },
          {
            proName: 'FOREXCOM:NSXUSD',
            title: 'US 100 Cash CFD'
          },
          {
            proName: 'FX_IDC:EURUSD',
            title: 'EUR to USD'
          },
          {
            proName: 'BITSTAMP:BTCUSD',
            title: 'Bitcoin'
          },
          {
            description: 'Apple Inc',
            proName: 'NASDAQ:AAPL'
          },
          {
            description: 'Alphabet Inc',
            proName: 'NASDAQ:GOOGL'
          }
        ],
        showSymbolLogo: true,
        isTransparent: true,
        displayMode: 'adaptive',
        colorTheme: 'light',
        locale: 'en'
      })

      containerElement.appendChild(script)
    }, 0)

    return () => {
      window.clearTimeout(timerId)
      if (widgetElement) {
        widgetElement.innerHTML = ''
      }
    }
  }, [])

  return (
    <div
      className="tradingview-widget-container mb-2 md:min-h-20 min-h-28"
      ref={container}
    >
      <div className="tradingview-widget-container__widget"></div>
      <div className="tradingview-widget-copyright flex justify-end mr-2">
        <a
          href="https://www.tradingview.com/"
          rel="noopener nofollow"
          target="_blank"
          className="justify-end text-right"
        >
          <span className="">Track all markets on TradingView</span>
        </a>
      </div>
    </div>
  )
}
