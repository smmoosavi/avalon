import { startServer } from './http'

startServer({
  development: {
    origin: 'http://127.0.0.1:5173',
    token: Bun.env.COMMAND_CENTER_DEV_TOKEN,
  },
})
