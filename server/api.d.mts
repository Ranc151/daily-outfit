import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

export function handleApi(req: IncomingMessage, res: ServerResponse): Promise<boolean>
export function weatherProxyPlugin(): Plugin
