export default function NotFound() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center text-center">
      <h1 className="text-3xl font-bold text-gray-900">Page not found</h1>
      <p className="text-gray-600 mt-2">The page you are looking for does not exist.</p>
      <a href="/" className="mt-4 text-blue-600">Go back home</a>
    </div>
  )
}


