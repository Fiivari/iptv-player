import { AlertCircle } from 'lucide-react'

export default function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-red-900/20 border border-red-800 px-4 py-3 text-red-400 text-sm">
      <AlertCircle size={16} />
      {message}
    </div>
  )
}
