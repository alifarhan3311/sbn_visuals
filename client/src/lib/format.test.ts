import { describe, expect, it } from 'vitest'
import { clock, timecode } from './format'

describe('timecode', () => {
  it.each([[0, '00:00:00:00'], [14 + 7 / 24, '00:00:14:07'], [59 + 23 / 24, '00:00:59:23'], [60, '00:01:00:00'], [3661.5, '01:01:01:12'], [-1, '00:00:00:00']])(
    '%f -> %s', (seconds, expected) => expect(timecode(seconds)).toBe(expected),
  )
  it('formats review timecodes', () => expect(clock(84.9)).toBe('00:01:24'))
})
