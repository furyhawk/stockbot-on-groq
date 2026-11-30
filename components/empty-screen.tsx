import { ExternalLink } from '@/components/external-link'

const descriptionLinks = {
  aiSdk: 'https://sdk.vercel.ai',
  tradingView: 'https://tradingview.com',
  groq: 'https://groq.com'
} as const

export function EmptyScreen() {
  return (
    <div className="mx-auto max-w-2xl px-4">
      <section
        aria-labelledby="empty-screen-title"
        className="flex flex-col gap-2 rounded-lg border bg-background p-8"
      >
        <h1 id="empty-screen-title" className="text-lg font-semibold">
          Welcome to the StockBot powered by Groq!
        </h1>
        <p className="text-sm leading-normal">
          Open source AI chatbot that uses function calling to render relevant
          TradingView stock market widgets.{' '}
          <span className="text-muted-foreground">
            Built with{' '}
            <ExternalLink href={descriptionLinks.aiSdk}>
              Vercel AI SDK
            </ExternalLink>
            ,{' '}
            <ExternalLink href={descriptionLinks.tradingView}>
              TradingView Widgets
            </ExternalLink>
            , and powered by{' '}
            <ExternalLink href={descriptionLinks.groq}>
              qwen/qwen3-32b
            </ExternalLink>
          </span>
        </p>
      </section>
    </div>
  )
}
