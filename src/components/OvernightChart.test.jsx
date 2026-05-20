import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import OvernightChart from './OvernightChart.jsx'

const TEMP_HOURS = [
  { hour: 22, temp: 65 },
  { hour: 23, temp: 62 },
  { hour: 0,  temp: 55 }, // coldest
  { hour: 1,  temp: 56 },
  { hour: 2,  temp: 57 },
  { hour: 3,  temp: 58 },
  { hour: 4,  temp: 59 },
  { hour: 5,  temp: 61 },
  { hour: 6,  temp: 63 },
]

const AQI_HOURS = [
  { hour: 22, aqi: 45 }, // worst
  { hour: 23, aqi: 40 },
  { hour: 0,  aqi: 38 },
  { hour: 1,  aqi: 35 },
  { hour: 2,  aqi: 20 },
  { hour: 3,  aqi: 15 },
  { hour: 4,  aqi: 12 },
  { hour: 5,  aqi: 10 },
  { hour: 6,  aqi: 8  },
]

describe('OvernightChart', () => {
  it('renders null when hours is empty', () => {
    const { container } = render(<OvernightChart type="temp" hours={[]} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders null when hours is undefined', () => {
    const { container } = render(<OvernightChart type="temp" hours={undefined} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders one bar rect per hour', () => {
    const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
    const rects = container.querySelectorAll('rect')
    // 2 rects per bar: transparent hit area + colored bar
    expect(rects).toHaveLength(TEMP_HOURS.length * 2)
  })

  it('calls onClose when × button is clicked', () => {
    const onClose = vi.fn()
    render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={onClose} />)
    fireEvent.click(screen.getByLabelText('Close chart'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  describe('sr-only summary', () => {
    it('includes "4 coldest overnight hours" for temp', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      expect(screen.getByText(/4 coldest overnight hours/i)).toBeDefined()
    })

    it('includes "4 worst overnight hours" for AQI', () => {
      render(<OvernightChart type="aqi" hours={AQI_HOURS} onClose={vi.fn()} />)
      expect(screen.getByText(/4 worst overnight hours/i)).toBeDefined()
    })

    it('lists the 4 coldest hour labels in temp summary', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      // Coldest 4: 55° (12a), 56° (1a), 57° (2a), 58° (3a)
      const summary = screen.getByText(/4 coldest overnight hours/i)
      expect(summary.textContent).toMatch(/12a 55°/)
      expect(summary.textContent).toMatch(/1a 56°/)
    })
  })

  describe('tab semantics', () => {
    it('active Temp tab has role=tab and aria-selected=true', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onSwitch={vi.fn()} onClose={vi.fn()} />)
      const tabs = screen.getAllByRole('tab')
      const tempTab = tabs.find(t => t.textContent.includes('Temp'))
      expect(tempTab).toHaveAttribute('aria-selected', 'true')
    })

    it('inactive Air tab has role=tab and aria-selected=false', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onSwitch={vi.fn()} onClose={vi.fn()} />)
      const tabs = screen.getAllByRole('tab')
      const airTab = tabs.find(t => t.textContent.includes('Air'))
      expect(airTab).toHaveAttribute('aria-selected', 'false')
    })

    it('active Air tab has aria-selected=true when type=aqi', () => {
      render(<OvernightChart type="aqi" hours={AQI_HOURS} onSwitch={vi.fn()} onClose={vi.fn()} />)
      const tabs = screen.getAllByRole('tab')
      const airTab = tabs.find(t => t.textContent.includes('Air'))
      expect(airTab).toHaveAttribute('aria-selected', 'true')
    })

    it('tab container has role=tablist', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onSwitch={vi.fn()} onClose={vi.fn()} />)
      expect(screen.getByRole('tablist')).toBeDefined()
    })

    it('chart area has role=tabpanel', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      expect(screen.getByRole('tabpanel')).toBeDefined()
    })
  })

  describe('tab switching', () => {
    it('calls onSwitch("aqi") when Air tab is clicked', () => {
      const onSwitch = vi.fn()
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onSwitch={onSwitch} onClose={vi.fn()} />)
      fireEvent.click(screen.getByRole('tab', { name: /air/i }))
      expect(onSwitch).toHaveBeenCalledWith('aqi')
    })

    it('calls onSwitch("temp") when Temp tab is clicked from AQI view', () => {
      const onSwitch = vi.fn()
      render(<OvernightChart type="aqi" hours={AQI_HOURS} onSwitch={onSwitch} onClose={vi.fn()} />)
      fireEvent.click(screen.getByRole('tab', { name: /temp/i }))
      expect(onSwitch).toHaveBeenCalledWith('temp')
    })

    it('does not render Air tab when onSwitch is not provided', () => {
      render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const tabs = screen.getAllByRole('tab')
      expect(tabs).toHaveLength(1)
      expect(tabs[0].textContent).toMatch(/Temp/)
    })
  })

  describe('pointer interaction (mouse)', () => {
    it('onPointerEnter from mouse shows value label on a non-highlighted bar', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      const textsBefore = Array.from(container.querySelectorAll('text')).map(el => el.textContent)
      expect(textsBefore).not.toContain('65°')

      fireEvent.pointerEnter(groups[0], { pointerType: 'mouse' })
      const textsAfter = Array.from(container.querySelectorAll('text')).map(el => el.textContent)
      expect(textsAfter).toContain('65°')
    })

    it('onPointerLeave from mouse removes the value label', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.pointerEnter(groups[0], { pointerType: 'mouse' })
      fireEvent.pointerLeave(groups[0], { pointerType: 'mouse' })
      const texts = Array.from(container.querySelectorAll('text')).map(el => el.textContent)
      expect(texts).not.toContain('65°')
    })

    it('touch pointerEnter does not show value label (click handles touch)', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.pointerEnter(groups[0], { pointerType: 'touch' })
      const texts = Array.from(container.querySelectorAll('text')).map(el => el.textContent)
      expect(texts).not.toContain('65°')
    })

    it('onPointerEnter on an already-highlighted bar does not duplicate its value label', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.pointerEnter(groups[2], { pointerType: 'mouse' })
      const matches = Array.from(container.querySelectorAll('text')).filter(el => el.textContent === '55°')
      expect(matches).toHaveLength(1)
    })
  })

  describe('click/tap interaction', () => {
    it('clicking a non-highlighted bar shows its value label (sticky)', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      expect(Array.from(container.querySelectorAll('text')).map(el => el.textContent)).not.toContain('65°')

      fireEvent.click(groups[0])
      expect(Array.from(container.querySelectorAll('text')).map(el => el.textContent)).toContain('65°')
    })

    it('clicking the same bar again dismisses the label', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.click(groups[0])
      fireEvent.click(groups[0])
      expect(Array.from(container.querySelectorAll('text')).map(el => el.textContent)).not.toContain('65°')
    })

    it('clicking a different bar moves the label', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.click(groups[0])  // select hour 22 (65°)
      fireEvent.click(groups[1])  // select hour 23 (62°) instead
      const texts = Array.from(container.querySelectorAll('text')).map(el => el.textContent)
      expect(texts).toContain('62°')
      expect(texts).not.toContain('65°')
    })

    it('label persists after pointer leaves when bar is selected', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const groups = container.querySelectorAll('svg g')
      fireEvent.click(groups[0])
      fireEvent.pointerLeave(groups[0], { pointerType: 'mouse' })
      expect(Array.from(container.querySelectorAll('text')).map(el => el.textContent)).toContain('65°')
    })
  })

  describe('hour labels', () => {
    it('renders 10p label for hour 22', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const textEls = container.querySelectorAll('text')
      const labels = Array.from(textEls).map(el => el.textContent)
      expect(labels).toContain('10p')
    })

    it('renders 12a label for hour 0', () => {
      const { container } = render(<OvernightChart type="temp" hours={TEMP_HOURS} onClose={vi.fn()} />)
      const textEls = container.querySelectorAll('text')
      const labels = Array.from(textEls).map(el => el.textContent)
      expect(labels).toContain('12a')
    })
  })
})
