import { ClaudeStyleSegmentGroup } from '../../client/src/shared/segment-group'
import { SEGMENT_CLASS } from '../../client/src/shared/segment-control'
import type { SegmentOption } from '../../client/src/features/settings/settings-controls'

// The standalone host has no DSH settings registry. The palette editor only
// needs the shared segmented control and its keyboard-accessible buttons.
export function segment<V extends string>(options: readonly SegmentOption<V>[], active: string, pick: (value: V) => void, disabled = false) {
  return <ClaudeStyleSegmentGroup>
    {options.map(({ value, label }) => <button type="button" key={value} className={SEGMENT_CLASS}
      disabled={disabled} data-active={value === active ? '' : undefined}
      aria-pressed={value === active} onClick={() => pick(value)}>{label}</button>)}
  </ClaudeStyleSegmentGroup>
}

export function createSettingsControls() { return { segment } }
