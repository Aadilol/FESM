import { monitor } from './monitor.ts'
import { resolve } from 'node:path'
import { runtime } from './runtime.ts'
import { vault } from './backup.ts'

process.umask(0o077)
const root = resolve(process.env.FESM_BACKUP_DIR || 'backups')
const archive = vault(runtime, root, Number(process.env.FESM_BACKUP_KEEP ?? 7))
const [command, name, destination] = process.argv.slice(2)
switch (command) {
  case 'monitor': {
    const report = monitor(archive)
    console.log(JSON.stringify(report, null, 2))
    if (report.warnings.length) process.exitCode = 1
    break
  }
  case 'save':
    console.log(await archive.save())
    break
  case 'list':
    for (const item of archive.list()) console.log(new Date(item.time).toISOString(), item.name)
    break
  case 'verify':
    console.log(await archive.verify(name ?? archive.list()[0]?.name))
    break
  case 'restore':
    if (!name || !destination) throw Error('Supply a backup filename and a fresh destination directory')
    console.log(await archive.verify(name, resolve(destination)))
    break
  case 'status':
    console.log(runtime.environment, archive.healthy() ? 'current' : 'missing or overdue')
    if (!archive.healthy()) process.exitCode = 1
    break
  case 'schedule': {
    let previousSize: number | undefined
    let stopped = false
    let timer: NodeJS.Timeout
    function stop() { stopped = true; clearTimeout(timer) }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    async function check() {
      try {
        if (archive.due()) console.log(await archive.save('daily'))
      } catch (error) { console.error('Backup failed, retrying in five minutes', error) }
      try {
        const report = monitor(archive)
        const growthBytes = previousSize === undefined ? null : report.databaseBytes - previousSize
        previousSize = report.databaseBytes
        console.log(JSON.stringify({ ...report, growthBytes }))
      }
      catch (error) { console.error('Operations report unavailable', error) }
      if (!stopped) timer = setTimeout(check, 300000)
    }
    await check()
    break
  }
  default: throw Error('Expected save, list, verify, restore, status or schedule')
}
