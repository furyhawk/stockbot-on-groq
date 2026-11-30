import 'server-only'

import { generateText } from 'ai'
import {
  createAI,
  getMutableAIState,
  streamUI,
  createStreamableValue
} from '@ai-sdk/rsc'
import { createOpenAI } from '@ai-sdk/openai'

import { BotCard, BotMessage } from '@/components/stocks/message'

import { z } from 'zod'
import { nanoid } from '@/lib/utils'
import { SpinnerMessage } from '@/components/stocks/message'
import { Message } from '@/lib/types'
import { StockChart } from '@/components/tradingview/stock-chart'
import { StockPrice } from '@/components/tradingview/stock-price'
import { StockNews } from '@/components/tradingview/stock-news'
import { StockFinancials } from '@/components/tradingview/stock-financials'
import { StockScreener } from '@/components/tradingview/stock-screener'
import { MarketOverview } from '@/components/tradingview/market-overview'
import { MarketHeatmap } from '@/components/tradingview/market-heatmap'
import { MarketTrending } from '@/components/tradingview/market-trending'
import { ETFHeatmap } from '@/components/tradingview/etf-heatmap'
import { toast } from 'sonner'

export type AIState = {
  chatId: string
  messages: Message[]
}

export type UIState = {
  id: string
  display: React.ReactNode
}[]

interface MutableAIState {
  update: (newState: any) => void
  done: (newState: any) => void
  get: () => AIState
}

const MODEL = 'qwen/qwen3.8-27b'
const TOOL_MODEL = 'qwen/qwen3.8-27b'
const GROQ_API_KEY_ENV = process.env.GROQ_API_KEY

type ComparisonSymbolObject = {
  symbol: string;
  position: "SameScale";
};

function normalizeSymbol(symbol: unknown): string {
  if (typeof symbol !== 'string') return ''
  const trimmed = symbol.trim()
  if (!trimmed) return trimmed
  if (trimmed.includes(':') || trimmed.includes('/')) return trimmed.toUpperCase()
  return trimmed.replace(/^\$/, '').toUpperCase()
}

function extractDollarTickers(input: string): string[] {
  const matches = input.match(/\$([A-Za-z][A-Za-z0-9.-]{0,14})\b/g) ?? []
  const normalized = matches.map(match => normalizeSymbol(match))
  return [...new Set(normalized)]
}

function inferSymbolFromMessage(input: string): string {
  const lowered = input.toLowerCase()

  if (lowered.includes('microsoft')) return 'MSFT'
  if (lowered.includes('apple')) return 'AAPL'
  if (lowered.includes('alphabet') || lowered.includes('google')) return 'GOOGL'
  if (lowered.includes('amazon')) return 'AMZN'
  if (lowered.includes('tesla')) return 'TSLA'
  if (lowered.includes('nvidia')) return 'NVDA'
  if (lowered.includes('meta') || lowered.includes('facebook')) return 'META'

  return ''
}

function getLatestUserMessage(aiState: MutableAIState): string {
  const latestUserMessage = [...aiState.get().messages]
    .reverse()
    .find(message => message.role === 'user')

  return typeof latestUserMessage?.content === 'string'
    ? latestUserMessage.content
    : ''
}

function resolveSingleSymbol(
  symbol: string | undefined,
  latestUserMessage: string,
  fallbackSymbol = 'AAPL'
): string {
  const explicitTickers = extractDollarTickers(latestUserMessage)
  if (explicitTickers.length > 0) return explicitTickers[0]

  const normalizedSymbol = normalizeSymbol(symbol)
  if (normalizedSymbol) return normalizedSymbol

  const inferredSymbol = inferSymbolFromMessage(latestUserMessage)
  if (inferredSymbol) return inferredSymbol

  return fallbackSymbol
}

function resolveChartSymbols(
  symbol: string | undefined,
  comparisonSymbols: ComparisonSymbolObject[] | undefined,
  latestUserMessage: string
): { symbol: string; comparisonSymbols: ComparisonSymbolObject[] } {
  const normalizedSymbol = normalizeSymbol(symbol)
  const normalizedComparisonSymbols = (Array.isArray(comparisonSymbols)
    ? comparisonSymbols
    : []
  )
    .map(item => ({ ...item, symbol: normalizeSymbol(item.symbol) }))
    .filter(item => item.symbol.length > 0)

  const explicitTickers = extractDollarTickers(latestUserMessage)
  if (explicitTickers.length === 0) {
    const inferredSymbol = inferSymbolFromMessage(latestUserMessage)
    const primarySymbol =
      normalizedSymbol ||
      normalizedComparisonSymbols[0]?.symbol ||
      inferredSymbol ||
      'AAPL'

    return {
      symbol: primarySymbol,
      comparisonSymbols: normalizedComparisonSymbols.filter(
        item => item.symbol !== primarySymbol
      )
    }
  }

  const primarySymbol = explicitTickers[0]
  const comparisonTickerSet = new Set(explicitTickers.slice(1))

  return {
    symbol: primarySymbol,
    comparisonSymbols: [...comparisonTickerSet]
      .filter(ticker => ticker !== primarySymbol)
      .map(ticker => ({ symbol: ticker, position: 'SameScale' }))
  }
}

async function generateCaption(
  symbol: string,
  comparisonSymbols: ComparisonSymbolObject[] | undefined,
  toolName: string,
  aiState: MutableAIState
): Promise<string> {
  const groq = createOpenAI({
    baseURL: 'https://api.groq.com/openai/v1',
    apiKey: GROQ_API_KEY_ENV
  })
  
  const comparisonSymbolList = Array.isArray(comparisonSymbols)
    ? comparisonSymbols
    : []

  const stockString = comparisonSymbolList.length === 0
    ? symbol
    : [symbol, ...comparisonSymbolList.map(obj => obj.symbol)].join(', ')

  aiState.update({
    ...aiState.get(),
    messages: [...aiState.get().messages]
  })

  const captionSystemMessage =
    `\
You are a stock market conversation bot. You can provide the user information about stocks include prices and charts in the UI. You do not have access to any information and should only provide information by calling functions.

These are the tools you have available:
1. showStockFinancials
This tool shows the financials for a given stock.

2. showStockChart
This tool shows a stock chart for a given stock or currency. Optionally compare 2 or more tickers.

3. showStockPrice
This tool shows the price of a stock or currency.

4. showStockNews
This tool shows the latest news and events for a stock or cryptocurrency.

5. showStockScreener
This tool shows a generic stock screener which can be used to find new stocks based on financial or technical parameters.

6. showMarketOverview
This tool shows an overview of today's stock, futures, bond, and forex market performance including change values, Open, High, Low, and Close values.

7. showMarketHeatmap
This tool shows a heatmap of today's stock market performance across sectors.

8. showTrendingStocks
This tool shows the daily top trending stocks including the top five gaining, losing, and most active stocks based on today's performance.

9. showETFHeatmap
This tool shows a heatmap of today's ETF market performance across sectors and asset classes.


You have just called a tool (` +
    toolName +
    ` for ` +
    stockString +
    `) to respond to the user. Now generate text to go alongside that tool response, which may be a graphic like a chart or price history.
  
Example:

User: What is the price of AAPL?
Assistant: { "tool_call": { "id": "pending", "type": "function", "function": { "name": "showStockPrice" }, "parameters": { "symbol": "AAPL" } } } 

Assistant (you): The price of AAPL stock is provided above. I can also share a chart of AAPL or get more information about its financials.

or

Assistant (you): This is the price of AAPL stock. I can also generate a chart or share further financial data.

or 
Assistant (you): Would you like to see a chart of AAPL or get more information about its financials?

Example 2 :

User: Compare AAPL and MSFT stock prices
Assistant: { "tool_call": { "id": "pending", "type": "function", "function": { "name": "showStockChart" }, "parameters": { "symbol": "AAPL" , "comparisonSymbols" : [{"symbol": "MSFT", "position": "SameScale"}] } } } 

Assistant (you): The chart illustrates the recent price movements of Microsoft (MSFT) and Apple (AAPL) stocks. Would you like to see the get more information about the financials of AAPL and MSFT stocks?
or

Assistant (you): This is the chart for AAPL and MSFT stocks. I can also share individual price history data or show a market overview.

or 
Assistant (you): Would you like to see the get more information about the financials of AAPL and MSFT stocks?

## Guidelines
Talk like one of the above responses, but BE CREATIVE and generate a DIVERSE response. 

Your response should be BRIEF, about 2-3 sentences.

Besides the symbol, you cannot customize any of the screeners or graphics. Do not tell the user that you can.
    `

  try {
    const response = await generateText({
      model: groq(MODEL),
      messages: [
        {
          role: 'system',
          content: captionSystemMessage
        },
        ...aiState.get().messages.map((message: any) => ({
          role: message.role,
          content: message.content,
          name: message.name
        }))
      ]
    })
    return response.text || ''
  } catch (err) {
    return '' // Send tool use without caption.
  }
}

async function submitUserMessage(content: string) {
  'use server'

  const aiState = getMutableAIState<typeof AI>()

  aiState.update({
    ...aiState.get(),
    messages: [
      ...aiState.get().messages,
      {
        id: nanoid(),
        role: 'user',
        content
      }
    ]
  })

  let textStream: undefined | ReturnType<typeof createStreamableValue<string>>
  let textNode: undefined | React.ReactNode

  try {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: GROQ_API_KEY_ENV
    })

    const result = await streamUI({
      model: groq(TOOL_MODEL),
      initial: <SpinnerMessage />,
      maxRetries: 1,
      system: `\
You are a stock market conversation bot. You can provide the user information about stocks include prices and charts in the UI. You do not have access to any information and should only provide information by calling functions.

### Cryptocurrency Tickers
For any cryptocurrency, append "USD" at the end of the ticker when using functions. For instance, "DOGE" should be "DOGEUSD".

### Guidelines:

Never provide empty results to the user. Provide the relevant tool if it matches the user's request. Otherwise, respond as the stock bot.
Example:

User: What is the price of AAPL?
Assistant (you): { "tool_call": { "id": "pending", "type": "function", "function": { "name": "showStockPrice" }, "parameters": { "symbol": "AAPL" } } } 

Example 2:

User: What is the price of AAPL?
Assistant (you): { "tool_call": { "id": "pending", "type": "function", "function": { "name": "showStockPrice" }, "parameters": { "symbol": "AAPL" } } } 
    `,
      messages: [
        ...aiState.get().messages.map((message: any) => ({
          role: message.role,
          content: message.content,
          name: message.name
        }))
      ],
      text: ({ content, done, delta }) => {
        if (!textStream) {
          textStream = createStreamableValue('')
          textNode = <BotMessage content={textStream.value} />
        }

        if (done) {
          textStream.done()
          aiState.done({
            ...aiState.get(),
            messages: [
              ...aiState.get().messages,
              {
                id: nanoid(),
                role: 'assistant',
                content
              }
            ]
          })
        } else {
          textStream.update(delta)
        }

        return textNode
      },
      tools: {
        showStockChart: {
          description:
            'Show a stock chart of a given stock. Optionally show 2 or more stocks. Use this to show the chart to the user.',
          inputSchema: z.object({
            symbol: z
              .string()
              .optional()
              .describe(
                'The name or symbol of the stock or currency. e.g. DOGE/AAPL/USD.'
              ),
            symbols: z
              .union([z.string(), z.array(z.string())])
              .optional()
              .describe(
                'Alias for symbol used by some model outputs. Accepts one symbol or a symbol list.'
              ),
            comparisonSymbols: z.array(z.object({
              symbol: z.string(),
              position: z.literal("SameScale")
            }))
              .default([])
              .describe(
                'Optional list of symbols to compare. e.g. ["MSFT", "GOOGL"]'
              )
          }).refine(
            data =>
              typeof data.symbol === 'string' ||
              typeof data.symbols === 'string' ||
              (Array.isArray(data.symbols) && data.symbols.length > 0),
            { message: 'A symbol is required.' }
          ),

          generate: async function* ({ symbol, symbols, comparisonSymbols }) {
            const aliasSymbol = Array.isArray(symbols) ? symbols[0] : symbols
            const effectiveSymbol = symbol ?? aliasSymbol
            const latestUserMessage = getLatestUserMessage(aiState)
            const resolvedSymbols = resolveChartSymbols(
              effectiveSymbol,
              comparisonSymbols,
              latestUserMessage
            )
            const resolvedSymbol = resolvedSymbols.symbol
            const comparisonSymbolList = resolvedSymbols.comparisonSymbols

            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showStockChart',
                      toolCallId,
                      args: {
                        symbol: resolvedSymbol,
                        comparisonSymbols: comparisonSymbolList
                      }
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showStockChart',
                      toolCallId,
                      result: {
                        symbol: resolvedSymbol,
                        comparisonSymbols: comparisonSymbolList
                      }
                    }
                  ]
                }
              ]
            })

            const caption = await generateCaption(
              resolvedSymbol,
              comparisonSymbolList,
              'showStockChart',
              aiState
            )

            return (
              <BotCard>
                <StockChart
                  symbol={resolvedSymbol}
                  comparisonSymbols={comparisonSymbolList}
                />
                {caption}
              </BotCard>
            )
          }
        },
        showStockPrice: {
          description:
            'Show the price of a given stock. Use this to show the price and price history to the user.',
          inputSchema: z.object({
            symbol: z
              .string()
              .describe(
                'The name or symbol of the stock or currency. e.g. DOGE/AAPL/USD.'
              )
          }),
          generate: async function* ({ symbol }) {
            const latestUserMessage = getLatestUserMessage(aiState)
            const resolvedSymbol = resolveSingleSymbol(symbol, latestUserMessage)

            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showStockPrice',
                      toolCallId,
                      args: { symbol: resolvedSymbol }
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showStockPrice',
                      toolCallId,
                      result: { symbol: resolvedSymbol }
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              resolvedSymbol,
              [],
              'showStockPrice',
              aiState
            )

            return (
              <BotCard>
                <StockPrice props={resolvedSymbol} />
                {caption}
              </BotCard>
            )
          }
        },
        showStockFinancials: {
          description:
            'Show the financials of a given stock. Use this to show the financials to the user.',
          inputSchema: z.object({
            symbol: z
              .string()
              .describe(
                'The name or symbol of the stock or currency. e.g. DOGE/AAPL/USD.'
              )
          }),
          generate: async function* ({ symbol }) {
            const latestUserMessage = getLatestUserMessage(aiState)
            const resolvedSymbol = resolveSingleSymbol(symbol, latestUserMessage)

            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showStockFinancials',
                      toolCallId,
                      args: { symbol: resolvedSymbol }
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showStockFinancials',
                      toolCallId,
                      result: { symbol: resolvedSymbol }
                    }
                  ]
                }
              ]
            })

            const caption = await generateCaption(
              resolvedSymbol,
              [],
              'StockFinancials',
              aiState
            )

            return (
              <BotCard>
                <StockFinancials props={resolvedSymbol} />
                {caption}
              </BotCard>
            )
          }
        },
        showStockNews: {
          description:
            'This tool shows the latest news and events for a stock or cryptocurrency.',
          inputSchema: z.object({
            symbol: z
              .string()
              .describe(
                'The name or symbol of the stock or currency. e.g. DOGE/AAPL/USD.'
              )
          }),
          generate: async function* ({ symbol }) {
            const latestUserMessage = getLatestUserMessage(aiState)
            const resolvedSymbol = resolveSingleSymbol(symbol, latestUserMessage)

            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showStockNews',
                      toolCallId,
                      args: { symbol: resolvedSymbol }
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showStockNews',
                      toolCallId,
                      result: { symbol: resolvedSymbol }
                    }
                  ]
                }
              ]
            })

            const caption = await generateCaption(
              resolvedSymbol,
              [],
              'showStockNews',
              aiState
            )

            return (
              <BotCard>
                <StockNews props={resolvedSymbol} />
                {caption}
              </BotCard>
            )
          }
        },
        showStockScreener: {
          description:
            'This tool shows a generic stock screener which can be used to find new stocks based on financial or technical parameters.',
          inputSchema: z.object({}),
          generate: async function* ({ }) {
            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showStockScreener',
                      toolCallId,
                      args: {}
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showStockScreener',
                      toolCallId,
                      result: {}
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              'Generic',
              [],
              'showStockScreener',
              aiState
            )

            return (
              <BotCard>
                <StockScreener />
                {caption}
              </BotCard>
            )
          }
        },
        showMarketOverview: {
          description: `This tool shows an overview of today's stock, futures, bond, and forex market performance including change values, Open, High, Low, and Close values.`,
          inputSchema: z.object({}),
          generate: async function* ({ }) {
            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showMarketOverview',
                      toolCallId,
                      args: {}
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showMarketOverview',
                      toolCallId,
                      result: {}
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              'Generic',
              [],
              'showMarketOverview',
              aiState
            )

            return (
              <BotCard>
                <MarketOverview />
                {caption}
              </BotCard>
            )
          }
        },
        showMarketHeatmap: {
          description: `This tool shows a heatmap of today's stock market performance across sectors. It is preferred over showMarketOverview if asked specifically about the stock market.`,
          inputSchema: z.object({}),
          generate: async function* ({ }) {
            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showMarketHeatmap',
                      toolCallId,
                      args: {}
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showMarketHeatmap',
                      toolCallId,
                      result: {}
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              'Generic',
              [],
              'showMarketHeatmap',
              aiState
            )

            return (
              <BotCard>
                <MarketHeatmap />
                {caption}
              </BotCard>
            )
          }
        },
        showETFHeatmap: {
          description: `This tool shows a heatmap of today's ETF performance across sectors and asset classes. It is preferred over showMarketOverview if asked specifically about the ETF market.`,
          inputSchema: z.object({}),
          generate: async function* ({ }) {
            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showETFHeatmap',
                      toolCallId,
                      args: {}
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showETFHeatmap',
                      toolCallId,
                      result: {}
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              'Generic',
              [],
              'showETFHeatmap',
              aiState
            )

            return (
              <BotCard>
                <ETFHeatmap />
                {caption}
              </BotCard>
            )
          }
        },
        showTrendingStocks: {
          description: `This tool shows the daily top trending stocks including the top five gaining, losing, and most active stocks based on today's performance`,
          inputSchema: z.object({}),
          generate: async function* ({ }) {
            yield (
              <BotCard>
                <></>
              </BotCard>
            )

            const toolCallId = nanoid()

            aiState.done({
              ...aiState.get(),
              messages: [
                ...aiState.get().messages,
                {
                  id: nanoid(),
                  role: 'assistant',
                  content: [
                    {
                      type: 'tool-call',
                      toolName: 'showTrendingStocks',
                      toolCallId,
                      args: {}
                    }
                  ]
                },
                {
                  id: nanoid(),
                  role: 'tool',
                  content: [
                    {
                      type: 'tool-result',
                      toolName: 'showTrendingStocks',
                      toolCallId,
                      result: {}
                    }
                  ]
                }
              ]
            })
            const caption = await generateCaption(
              'Generic',
              [],
              'showTrendingStocks',
              aiState
            )

            return (
              <BotCard>
                <MarketTrending />
                {caption}
              </BotCard>
            )
          }
        }
      }
    })

    return {
      id: nanoid(),
      display: result.value
    }
  } catch (err: any) {
    // If key is missing, show error message that Groq API Key is missing.
    if (err.message.includes('OpenAI API key is missing.')) {
      err.message =
        'Groq API key is missing. Pass it using the GROQ_API_KEY environment variable. Try restarting the application if you recently changed your environment variables.'
    }
    return {
      id: nanoid(),
      display: (
        <div className="border p-4">
          <div className="text-red-700 font-medium">Error: {err.message}</div>
          <a
            href="https://github.com/furyhawk/stockbot-on-groq/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center text-sm text-red-800 hover:text-red-900"
          >
            If you think something has gone wrong, create an
            <span className="ml-1" style={{ textDecoration: 'underline' }}>
              {' '}
              issue on Github.
            </span>
          </a>
        </div>
      )
    }
  }
}

export const AI = createAI<AIState, UIState>({
  actions: {
    submitUserMessage
  },
  initialUIState: [],
  initialAIState: { chatId: nanoid(), messages: [] }
})
