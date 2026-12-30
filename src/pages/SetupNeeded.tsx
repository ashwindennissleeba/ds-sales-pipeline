import { Monogram } from '../components/Logo';

export default function SetupNeeded() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 p-6">
      <div className="max-w-lg rounded-2xl bg-white p-8 shadow-2xl">
        <Monogram size={56} />
        <h1 className="mt-4 font-display text-2xl font-bold text-navy-900">Connect your Supabase project</h1>
        <p className="mt-2 text-sm text-slate-600">The app needs a database before it can start. Create a <code>.env</code> file in the project folder (copy <code>.env.example</code>) with:</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-green-300">VITE_SUPABASE_URL=https://xxxx.supabase.co{'\n'}VITE_SUPABASE_ANON_KEY=eyJ...</pre>
        <p className="mt-3 text-sm text-slate-600">Then run the SQL migrations in <code>supabase/migrations</code> and restart. Full steps are in <code>README.md</code>.</p>
      </div>
    </div>
  );
}
