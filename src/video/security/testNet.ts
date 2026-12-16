/**
 * Yalnız testler için: herkese açık görünen adresleri yerel bir sunucuya bağlar, dış ağa hiç çıkmaz.
 * Denetim (ad çözme + adres kuralı) üretimdeki `lookup` ile aynen çalışır; yalnız son bağlantı yerele çevrilir.
 */
import http from 'node:http'
import net, { type AddressInfo, type LookupFunction } from 'node:net'

export type TestNet = { dialled: string[]; hits: Array<{ path: string; headers: http.IncomingHttpHeaders }>; close: () => Promise<void> }

export async function startTestNet(handler: http.RequestListener): Promise<TestNet> {
  const dialled: string[] = []
  const hits: TestNet['hits'] = []
  const server = http.createServer((req, res) => {
    hits.push({ path: req.url ?? '', headers: req.headers })
    handler(req, res)
  })
  const original = net.Socket.prototype.connect
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port

  net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
    const opts = (Array.isArray(args[0]) ? args[0][0] : args[0]) as { host: string; lookup?: LookupFunction }
    const dial = (address: string) => {
      dialled.push(address)
      original.call(this, { host: '127.0.0.1', port } as never)
    }
    if (net.isIP(opts.host)) dial(opts.host)
    else if (!opts.lookup) this.destroy(new Error('lookup yok: denetimsiz bağlantı'))
    else opts.lookup(opts.host, { all: true }, (err, list) => (err ? this.destroy(err) : dial((list as Array<{ address: string }>)[0]!.address)))
    return this
  } as never

  return {
    dialled,
    hits,
    close: async () => {
      net.Socket.prototype.connect = original
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
