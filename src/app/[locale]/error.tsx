"use client";

import Link from "next/link";

export default function Error() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 text-center px-4">
      <h1 className="text-8xl font-bold text-gray-900 dark:text-gray-100">500</h1>
      <h2 className="text-2xl font-semibold text-gray-700 dark:text-gray-300">
        Something went wrong
      </h2>
      <p className="text-gray-500 dark:text-gray-400 max-w-md">
        An unexpected error occurred. Please try again later.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white hover:bg-gray-700 transition-colors dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
      >
        Go home
      </Link>
    </div>
  );
}
