import WindowIllustration from './WindowIllustration.jsx'
import LocationInput from './LocationInput.jsx'

export default function WindowDecision({ decision, overnightLow, locationName, reason, onEdit, onCancelEdit, isEditing, onLocation }) {
  const isYes = decision === 'yes'
  const label = isYes ? 'Open your windows tonight' : 'Keep your windows closed tonight'

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-xs">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-slate-700 tracking-tight">Windon't</h1>
        <p className="text-slate-400 text-sm mt-1">Windo or Windon't?</p>
      </div>

      <WindowIllustration state={decision} />

      <div className="text-center flex flex-col items-center">
        <p className={`text-lg font-semibold ${isYes ? 'text-sky-500' : 'text-slate-500'}`}>
          {isYes ? 'Windo!' : "Windon't."}
        </p>
        {reason && (
          <p className="text-slate-400 text-sm mt-0.5">{reason}</p>
        )}
        {isEditing ? (
          <div className="mt-2 w-full">
            <LocationInput onLocation={onLocation} compact initialValue={locationName} onCancel={onCancelEdit} />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-1 mt-1">
              <p className="text-slate-500 text-sm">{locationName}</p>
              <button
                onClick={onEdit}
                aria-label="Change location"
                className="text-slate-300 hover:text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
              >
                <PencilIcon />
              </button>
            </div>
            <p className="text-slate-400 text-xs mt-0.5">{Math.round(overnightLow)}°F overnight</p>
          </>
        )}
      </div>
    </div>
  )
}

function PencilIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
    </svg>
  )
}
