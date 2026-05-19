import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import LocationInput from './LocationInput.jsx'

vi.mock('../lib/api.js', () => ({
  fetchSuggestions: vi.fn(),
  geocode: vi.fn(),
}))

import { fetchSuggestions, geocode } from '../lib/api.js'

const MOCK_SUGGESTIONS = [
  { name: 'Portland, OR', rawName: 'Portland', latitude: 45.52, longitude: -122.68 },
  { name: 'Portland, ME', rawName: 'Portland', latitude: 43.66, longitude: -70.26 },
]

beforeEach(() => {
  vi.clearAllMocks()
  fetchSuggestions.mockResolvedValue([])
})

describe('LocationInput', () => {
  describe('initial render', () => {
    it('renders combobox and label', () => {
      render(<LocationInput onLocation={vi.fn()} />)
      expect(screen.getByRole('combobox')).toBeDefined()
      expect(screen.getByLabelText(/enter your location/i)).toBeDefined()
    })

    it('submit button is disabled when query is empty', () => {
      render(<LocationInput onLocation={vi.fn()} />)
      expect(screen.getByRole('button', { name: /search/i })).toBeDisabled()
    })

    it('shows "Edit your location" label when onCancel is provided', () => {
      render(<LocationInput onLocation={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByText(/edit your location/i)).toBeDefined()
    })

    it('renders with initialValue pre-filled', () => {
      render(<LocationInput onLocation={vi.fn()} initialValue="Denver" />)
      expect(screen.getByRole('combobox').value).toBe('Denver')
    })
  })

  describe('suggestion display', () => {
    it('shows listbox after debounce when query is 2+ chars', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      await user.type(screen.getByRole('combobox'), 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      expect(screen.getAllByRole('option')).toHaveLength(2)
    })

    it('does not fetch for a single-character query', async () => {
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      await user.type(screen.getByRole('combobox'), 'P')
      await waitFor(() => {}, { timeout: 400 })
      expect(fetchSuggestions).not.toHaveBeenCalled()
    })

    it('clears listbox when query drops below 2 chars', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      await user.clear(input)
      await user.type(input, 'P')
      await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    })
  })

  describe('keyboard navigation', () => {
    async function renderWithSuggestions() {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      return { user, input }
    }

    it('ArrowDown highlights first option', async () => {
      const { user, input } = await renderWithSuggestions()
      await user.keyboard('{ArrowDown}')
      const options = screen.getAllByRole('option')
      expect(options[0]).toHaveAttribute('aria-selected', 'true')
      expect(options[1]).toHaveAttribute('aria-selected', 'false')
      expect(input).toHaveAttribute('aria-activedescendant', 'suggestion-0')
    })

    it('two ArrowDowns highlights second option', async () => {
      const { user } = await renderWithSuggestions()
      await user.keyboard('{ArrowDown}{ArrowDown}')
      const options = screen.getAllByRole('option')
      expect(options[0]).toHaveAttribute('aria-selected', 'false')
      expect(options[1]).toHaveAttribute('aria-selected', 'true')
    })

    it('ArrowUp from first option removes highlight', async () => {
      const { user, input } = await renderWithSuggestions()
      await user.keyboard('{ArrowDown}{ArrowUp}')
      const options = screen.getAllByRole('option')
      expect(options[0]).toHaveAttribute('aria-selected', 'false')
      expect(input).not.toHaveAttribute('aria-activedescendant')
    })

    it('ArrowDown clamps at last item', async () => {
      const { user } = await renderWithSuggestions()
      // MOCK_SUGGESTIONS has 2 items; press ArrowDown 10 times
      await user.keyboard('{ArrowDown}'.repeat(10))
      const options = screen.getAllByRole('option')
      expect(options[1]).toHaveAttribute('aria-selected', 'true')
    })
  })

  describe('Escape key', () => {
    it('Escape closes suggestions without calling onCancel', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const onCancel = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} onCancel={onCancel} />)
      await user.type(screen.getByRole('combobox'), 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(onCancel).not.toHaveBeenCalled()
    })

    it('Escape with no suggestions calls onCancel', async () => {
      const onCancel = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} onCancel={onCancel} />)
      await user.type(screen.getByRole('combobox'), 'P')
      await user.keyboard('{Escape}')
      expect(onCancel).toHaveBeenCalledOnce()
    })
  })

  describe('selecting a suggestion', () => {
    it('clicking a suggestion calls onLocation with that suggestion', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const onLocation = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={onLocation} />)
      await user.type(screen.getByRole('combobox'), 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      fireEvent.mouseDown(screen.getAllByRole('option')[0])
      expect(onLocation).toHaveBeenCalledWith(MOCK_SUGGESTIONS[0])
      expect(screen.queryByRole('listbox')).toBeNull()
    })

    it('Enter with a highlighted suggestion calls onLocation with it', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const onLocation = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={onLocation} />)
      await user.type(screen.getByRole('combobox'), 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      await user.keyboard('{ArrowDown}{Enter}')
      expect(onLocation).toHaveBeenCalledWith(MOCK_SUGGESTIONS[0])
    })
  })

  describe('form submit', () => {
    it('submit without ArrowDown picks first suggestion', async () => {
      fetchSuggestions.mockResolvedValue(MOCK_SUGGESTIONS)
      const onLocation = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={onLocation} />)
      await user.type(screen.getByRole('combobox'), 'Po')
      await waitFor(() => expect(screen.getByRole('listbox')).toBeDefined())
      await user.keyboard('{Enter}')
      expect(onLocation).toHaveBeenCalledWith(MOCK_SUGGESTIONS[0])
    })

    it('submit with no suggestions triggers geocode', async () => {
      const resolved = { name: 'Xyzzy', latitude: 0, longitude: 0 }
      geocode.mockResolvedValue(resolved)
      const onLocation = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={onLocation} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Xy')
      // wait for debounce to fire with empty results
      await waitFor(() => expect(fetchSuggestions).toHaveBeenCalled())
      fireEvent.submit(input.closest('form'))
      await waitFor(() => expect(onLocation).toHaveBeenCalledWith(resolved))
      expect(geocode).toHaveBeenCalledWith('Xy')
    })

    it('comma-state syntax picks the matching state suggestion', async () => {
      // debounce fires with 'Portland, ME' but returns nothing (no listbox shows)
      fetchSuggestions.mockResolvedValueOnce([])
      // handleSubmit re-fetches with just the city part 'Portland'
      fetchSuggestions.mockResolvedValueOnce(MOCK_SUGGESTIONS)
      const onLocation = vi.fn()
      const user = userEvent.setup()
      render(<LocationInput onLocation={onLocation} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Portland, ME')
      await waitFor(() => expect(fetchSuggestions).toHaveBeenCalled())
      expect(screen.queryByRole('listbox')).toBeNull()
      fireEvent.submit(input.closest('form'))
      await waitFor(() => expect(onLocation).toHaveBeenCalled())
      expect(onLocation).toHaveBeenCalledWith(MOCK_SUGGESTIONS[1])
    })
  })

  describe('loading and error states', () => {
    it('disables input while geocode is pending', async () => {
      geocode.mockImplementation(() => new Promise(() => {}))
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Xy')
      await waitFor(() => expect(fetchSuggestions).toHaveBeenCalled())
      fireEvent.submit(input.closest('form'))
      await waitFor(() => expect(screen.getByRole('combobox')).toBeDisabled())
    })

    it('shows error alert when geocode rejects', async () => {
      geocode.mockRejectedValue(new Error('No location found'))
      const user = userEvent.setup()
      render(<LocationInput onLocation={vi.fn()} />)
      const input = screen.getByRole('combobox')
      await user.type(input, 'Xy')
      await waitFor(() => expect(fetchSuggestions).toHaveBeenCalled())
      fireEvent.submit(input.closest('form'))
      await waitFor(() => expect(screen.getByRole('alert')).toBeDefined())
      expect(screen.getByRole('alert').textContent).toContain('No location found')
    })
  })
})
