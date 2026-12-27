/**
 * Two promises about starting a run, tested together because they are the same
 * complaint: a session must be something that exists, not a script that replays.
 *
 *   · the shelf — a new conversation does not delete the last one;
 *   · the opening — two seeds must not wake up in the same room with the same
 *     person and the same deadline.
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { freshState } from '../content.ts'
import {
  deleteSession,
  exportSessions,
  importSessions,
  loadIndex,
  newSessionId,
  readSession,
  titleOf,
  writeSession,
} from '../persistence.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'

class MemoryStorage {
  private map = new Map<string, string>()
  get length() {
    return this.map.size
  }
  clear() {
    this.map.clear()
  }
  getItem(key: string) {
    return this.map.get(key) ?? null
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.map.delete(key)
  }
  setItem(key: string, value: string) {
    this.map.set(key, value)
  }
}

beforeEach(() => {
  const storage = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
})

describe('what a reload is allowed to show', () => {
  /**
   * The complaint this fixes: open the app and find hundreds of words of a story
   * you never opened. Saves written under the old key namespace — including the
   * ones a scripted stand-in narrator wrote — must not be visible, and the shelf
   * must not hand the app a session to open by itself.
   */
  it('ignores saves written under the old key namespace', () => {
    localStorage.setItem('ravi.sessions.v1', JSON.stringify([{ id: 'sold', title: 'قدیمی', updatedAt: 1 }]))
    localStorage.setItem('ravi.save.v1', JSON.stringify(freshState('fa', 1)))
    expect(loadIndex()).toEqual([])
  })

  it('has no "open the newest run" entry point left', async () => {
    const module = await import('../persistence.ts')
    expect('lastSessionId' in module).toBe(false)
    expect('adoptLegacySave' in module).toBe(false)
  })

  it('still lists what it did write, so a run can be reopened by hand', () => {
    const id = newSessionId(9_000)
    writeSession(id, freshState('fa', 9))
    expect(loadIndex().map((entry) => entry.id)).toEqual([id])
    expect(readSession(id, 'fa')).toBeDefined()
  })
})

describe('the shelf of conversations', () => {
  it('keeps every run, with its own state, and lists the newest first', () => {
    const first = newSessionId(1_000)
    const second = newSessionId(2_000)
    let a = freshState('fa', 111)
    a = applyOrigin(a, makeOrigin({ name: 'سارا', temperament: 'آرام', looks: 'لاغر', past: 'کارگر', context: '' }, 1))
    let b = freshState('fa', 222)
    b = applyOrigin(b, makeOrigin({ name: 'کاوه', temperament: 'تند', looks: 'بلند', past: 'نگهبان', context: '' }, 2))

    writeSession(first, a)
    writeSession(second, b)

    const index = loadIndex()
    expect(index.map((entry) => entry.id)).toEqual([second, first])
    expect(readSession(first, 'fa')!.player.name.fa).toBe('سارا')
    expect(readSession(second, 'fa')!.player.name.fa).toBe('کاوه')
    // Each session's title comes from that session, not from the app.
    expect(index.find((entry) => entry.id === first)!.title).toContain('سارا')
  })

  it('writes the same id twice without duplicating the row', () => {
    const id = newSessionId(3_000)
    writeSession(id, freshState('fa', 5))
    writeSession(id, freshState('fa', 6))
    expect(loadIndex().filter((entry) => entry.id === id)).toHaveLength(1)
  })

  it('deletes one run and leaves the others alone', () => {
    const a = newSessionId(4_000)
    const b = newSessionId(5_000)
    writeSession(a, freshState('fa', 7))
    writeSession(b, freshState('fa', 8))
    deleteSession(a)
    expect(loadIndex().map((entry) => entry.id)).toEqual([b])
    expect(readSession(a, 'fa')).toBeUndefined()
    expect(readSession(b, 'fa')).toBeDefined()
  })

  it('titles a run with what the player said, once they have said something', () => {
    const state = freshState('fa', 9)
    const spoken = {
      ...state,
      log: [
        ...state.log,
        {
          id: 'p1',
          role: 'player' as const,
          day: 1,
          time: state.scene.time,
          place: state.scene.place,
          text: { fa: 'می‌خواهم به مخزن شرقی بروم و آب بیاورم.', en: 'I am going to the reservoir.' },
        },
      ],
    }
    expect(titleOf(spoken, 'fa')).toContain('مخزن شرقی')
  })
})

describe('the shelf can leave the browser and come back', () => {
  /**
   * Saves live in localStorage and nowhere else: no account, no server. That is the
   * honest design, and it means the app owes the player a way out — a file that can
   * be moved to another browser, another machine, or kept as a backup.
   */
  const played = (seed: number) => {
    const state = freshState('fa', seed)
    return {
      ...state,
      turn: 3,
      scene: { ...state.scene, time: '05:20', place: { fa: 'جایی که خودت شناختی', en: 'a place you named' } },
      log: [
        {
          id: 'l1',
          role: 'narrator' as const,
          channel: 'scene' as const,
          day: 1,
          time: '05:20',
          place: { fa: 'جایی که خودت شناختی', en: 'a place you named' },
          text: { fa: 'باران و یک کابلِ بریده.', en: 'Rain and a cut cable.' },
          source: 'model' as const,
        },
      ],
    }
  }

  it('writes every run into one file, and reads it back after the browser forgets', () => {
    const a = newSessionId(1_000)
    const b = newSessionId(2_000)
    writeSession(a, played(11))
    writeSession(b, played(22))

    const backup = exportSessions('fa')
    expect(backup.app).toBe('ravi')
    expect(backup.sessions).toHaveLength(2)

    localStorage.clear()
    expect(loadIndex()).toEqual([])

    const result = importSessions(JSON.stringify(backup), 'fa')
    expect(result).toEqual({ imported: 2, skipped: 0 })
    expect(loadIndex().map((meta) => meta.id).sort()).toEqual([a, b].sort())
    expect(readSession(a, 'fa')?.log).toHaveLength(1)
    expect(readSession(b, 'fa')?.scene.place.fa).toBe('جایی که خودت شناختی')
  })

  it('never rewinds a run that has moved on since the file was written', () => {
    const id = newSessionId(3_000)
    const old = { ...played(33), turn: 1 }
    writeSession(id, old)
    const backup = exportSessions('fa')

    // The player keeps playing, then imports yesterday's file by mistake.
    writeSession(id, { ...played(33), turn: 9 })
    const result = importSessions(JSON.stringify(backup), 'fa')
    expect(result.imported).toBe(0)
    expect(readSession(id, 'fa')?.turn).toBe(9)
  })

  it('counts a file it cannot read instead of throwing', () => {
    expect(importSessions('not json at all', 'fa')).toEqual({ imported: 0, skipped: 0 })
    expect(importSessions(JSON.stringify({ sessions: [{ meta: {}, state: {} }] }), 'fa')).toEqual({
      imported: 0,
      skipped: 1,
    })
  })
})
