import { runtime } from './runtime.ts'
import { supervise } from './supervise.ts'

if (runtime.environment === 'development')
  throw Error('Set FESM_ENV to staging or production for continuous collection')

const stop = supervise()
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
