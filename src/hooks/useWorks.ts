// Re-exported from WorksContext — works are fetched once per session (via
// WorksProvider, mounted in App.tsx) rather than once per page, since the
// payload is several megabytes at real-dataset scale.
export { useWorks } from '../context/WorksContext'
