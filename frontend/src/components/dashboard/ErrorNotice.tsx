import { AlertTriangle } from 'lucide-react';

export default function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <p className="flex-1">{message}</p>
      {onRetry && <button onClick={onRetry} className="font-semibold underline underline-offset-2 hover:text-red-950">Try again</button>}
    </div>
  );
}
