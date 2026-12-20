'use client';

import { useEffect, useState } from 'react';
import Forbidden from '../components/forbidden';
import Unauthorized from '../components/unauthorized';

const LEVEL_LABELS = {
  primary: 'Primary School',
  hs_base: 'High School (Basic Level)',
  hs_ext: 'High School (Advanced Level)',
};

function formatSubjectName(name) {
  return name
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SubjectCard({ subject, subjectUuid, selectedLevels, onToggle }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <h3 className="font-semibold text-slate-900">
        {formatSubjectName(subject.name)}
      </h3>
      <div className="mt-4 flex flex-wrap gap-2">
        {(subject.levels || []).map((level) => {
          const isSelected = selectedLevels.includes(level);

          return (
            <label
              key={`${subjectUuid}-${level}`}
              className={`inline-flex cursor-pointer select-none items-center rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
                isSelected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={isSelected}
                onChange={(event) =>
                  onToggle(subjectUuid, level, event.target.checked)
                }
              />
              {LEVEL_LABELS[level] || formatSubjectName(level)}
            </label>
          );
        })}
      </div>
    </article>
  );
}

export default function TutorPanel() {
  const [tutorSubjects, setTutorSubjects] = useState({});
  const [selectedTutorSubjects, setSelectedTutorSubjects] = useState({});
  const [onlineSubjects, setOnlineSubjects] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isGoingOffline, setIsGoingOffline] = useState(false);
  const [errorStatus, setErrorStatus] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      setErrorStatus(null);

      try {
        const onlineResponse = await fetch('/api/tutor/get-online-status', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!onlineResponse.ok) {
          if (!cancelled) {
            setErrorMessage(onlineResponse.statusText);
            setErrorStatus(onlineResponse.status);
          }
          return;
        }

        const onlineData = await onlineResponse.json();
        const subjectsResponse = await fetch('/api/tutor/get-tutor-subjects', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!subjectsResponse.ok) {
          const data = await subjectsResponse.json().catch(() => ({}));
          throw Object.assign(
            new Error(data.message || 'Failed to load tutor subjects'),
            { status: subjectsResponse.status }
          );
        }

        const data = await subjectsResponse.json();
        if (!cancelled) {
          const availableSubjects = data.tutorSubjects || {};
          setIsOnline(Boolean(onlineData.is_online));
          setTutorSubjects(availableSubjects);
          setSelectedTutorSubjects(availableSubjects);
          setOnlineSubjects(data.onlineSubjects || {});
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error.message || 'Something went wrong');
          setErrorStatus(error.status || null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleSubjectLevelToggle(subjectUuid, level, checked) {
    setSelectedTutorSubjects((previous) => {
      const currentSubject = tutorSubjects[subjectUuid];
      if (!currentSubject) return previous;

      const currentLevels = previous[subjectUuid]?.levels || [];
      const hasLevel = currentLevels.includes(level);
      let nextLevels = currentLevels;

      if (checked && !hasLevel) {
        nextLevels = [...currentLevels, level];
      } else if (!checked && hasLevel) {
        nextLevels = currentLevels.filter((item) => item !== level);
      }

      const next = { ...previous };
      if (nextLevels.length === 0) {
        delete next[subjectUuid];
      } else {
        next[subjectUuid] = {
          name: currentSubject.name,
          levels: nextLevels,
        };
      }
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setErrorStatus(null);

    try {
      const response = await fetch('/api/tutor/go-online', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjects: selectedTutorSubjects }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw Object.assign(
          new Error(data.message || 'Failed to go online'),
          { status: response.status }
        );
      }

      setOnlineSubjects(selectedTutorSubjects);
      setIsOnline(true);
    } catch (error) {
      setErrorMessage(error.message || 'Something went wrong');
      setErrorStatus(error.status || null);
    } finally {
      setSubmitting(false);
    }
  }

  async function goOffline() {
    setIsGoingOffline(true);
    setErrorMessage(null);
    setErrorStatus(null);

    try {
      const response = await fetch('/api/tutor/go-offline', {
        method: 'PATCH',
        credentials: 'include',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw Object.assign(
          new Error(data.message || 'Failed to go offline'),
          { status: response.status }
        );
      }

      setOnlineSubjects({});
      setIsOnline(false);
    } catch (error) {
      setErrorMessage(error.message || 'Something went wrong');
      setErrorStatus(error.status || null);
    } finally {
      setIsGoingOffline(false);
    }
  }

  if (errorStatus === 403) return <Forbidden />;
  if (errorStatus === 401) return <Unauthorized />;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center px-6">
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium text-slate-600 shadow-sm">
          Loading your tutor dashboard...
        </p>
      </div>
    );
  }

  const onlineSubjectCount = Object.keys(onlineSubjects).length;

  return (
    <div className="min-h-full w-full">
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 lg:py-14">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">
            Tutor dashboard
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Your availability
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
            Choose when students can find you and which subjects you are ready
            to teach.
          </p>
        </header>

        {errorMessage && (
          <p
            role="alert"
            className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
          >
            {errorMessage}
          </p>
        )}

        {isOnline ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
            <section
              aria-labelledby="online-status-heading"
              className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-6 shadow-sm sm:p-8"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-sm font-semibold text-emerald-800">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100"
                />
                Available to students
              </div>
              <h2
                id="online-status-heading"
                className="mt-6 text-3xl font-bold tracking-tight text-slate-950"
              >
                You&apos;re online
              </h2>
              <p className="mt-3 max-w-lg leading-7 text-slate-600">
                Students can find you for the subjects listed here. You can
                switch your availability off whenever you&apos;re done.
              </p>
              <button
                type="button"
                disabled={isGoingOffline}
                onClick={goOffline}
                className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl border border-rose-200 bg-white px-5 py-3 text-sm font-semibold text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGoingOffline ? 'Going offline...' : 'Go offline'}
              </button>
            </section>

            <section
              aria-labelledby="online-subjects-heading"
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    Your live listing
                  </p>
                  <h2
                    id="online-subjects-heading"
                    className="mt-1 text-xl font-bold tracking-tight text-slate-950"
                  >
                    Currently online
                  </h2>
                </div>
                <span className="inline-flex min-w-9 items-center justify-center rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">
                  {onlineSubjectCount}
                </span>
              </div>

              {onlineSubjectCount ? (
                <ul className="mt-6 space-y-3">
                  {Object.entries(onlineSubjects).map(
                    ([subjectUuid, subject]) => (
                      <li
                        key={subjectUuid}
                        className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4"
                      >
                        <h3 className="font-semibold text-slate-900">
                          {formatSubjectName(subject.name)}
                        </h3>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {(subject.levels || []).map((level) => (
                            <span
                              key={`${subjectUuid}-${level}`}
                              className="rounded-full border border-emerald-100 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800"
                            >
                              {LEVEL_LABELS[level] || formatSubjectName(level)}
                            </span>
                          ))}
                        </div>
                      </li>
                    )
                  )}
                </ul>
              ) : (
                <p className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm leading-6 text-slate-600">
                  No subjects are currently listed. Go offline and select
                  subjects to update your listing.
                </p>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            <section className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:p-8">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                >
                  <path
                    d="M12 3v9m6.36-6.36a9 9 0 1 1-12.72 0"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-500">
                  You&apos;re currently offline
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-950">
                  Set your teaching availability
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Select the subjects and levels you&apos;re ready to teach.
                  They&apos;ll be shown to students when you go online.
                </p>
              </div>
            </section>

            <form onSubmit={handleSubmit} className="space-y-6">
              <section
                aria-labelledby="available-subjects-heading"
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
              >
                <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2
                      id="available-subjects-heading"
                      className="text-xl font-bold tracking-tight text-slate-950"
                    >
                      Choose your subjects
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Pick one or more levels for each subject.
                    </p>
                  </div>
                  <span className="text-sm font-medium text-slate-500">
                    {Object.values(selectedTutorSubjects).reduce(
                      (total, subject) => total + subject.levels.length,
                      0
                    )}{' '}
                    levels selected
                  </span>
                </div>

                {Object.keys(tutorSubjects).length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                    No subjects are available for your profile yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {Object.entries(tutorSubjects).map(
                      ([subjectUuid, subject]) => (
                        <SubjectCard
                          key={subjectUuid}
                          subject={subject}
                          subjectUuid={subjectUuid}
                          selectedLevels={
                            selectedTutorSubjects[subjectUuid]?.levels || []
                          }
                          onToggle={handleSubjectLevelToggle}
                        />
                      )
                    )}
                  </div>
                )}
              </section>

              <div className="flex flex-col-reverse items-stretch justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:px-8">
                <p className="text-sm leading-6 text-slate-500">
                  Your listing will use the selected subject levels.
                </p>
                <button
                  type="submit"
                  disabled={submitting || Object.keys(tutorSubjects).length === 0}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Updating availability...' : 'Go online'}
                  {!submitting && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      className="h-4 w-4"
                    >
                      <path
                        d="M4 10h12m-5-5 5 5-5 5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
