'use client'

import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'

function mergeMessages(currentMessages, incomingMessages) {
  const messagesByUuid = new Map(
    [...currentMessages, ...incomingMessages].map((message) => [
      message.uuid,
      message,
    ])
  )

  return [...messagesByUuid.values()].sort(
    (first, second) =>
      new Date(first.created_at).getTime() -
      new Date(second.created_at).getTime()
  )
}

function getDisplayName(user) {
  return `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
}

function getInitials(user) {
  const name = getDisplayName(user)
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function Chat() {
  const [conversations, setConversations] = useState([])
  const [currentUserUuid, setCurrentUserUuid] = useState(null)
  const [selectedUser, setSelectedUser] = useState(null)
  const [mobileConversationListOpen, setMobileConversationListOpen] =
    useState(false)
  const [messages, setMessages] = useState([])
  const [conversationsLoading, setConversationsLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messageDraft, setMessageDraft] = useState('')
  const [messageSending, setMessageSending] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [sendError, setSendError] = useState(null)
  const [error, setError] = useState(null)
  const messagesRequestId = useRef(0)
  const selectedUserRef = useRef(null)
  const socketRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const messageInputRef = useRef(null)
  const focusMessageInputAfterSend = useRef(false)

  useEffect(() => {
    if (!messageSending && focusMessageInputAfterSend.current) {
      focusMessageInputAfterSend.current = false
      messageInputRef.current?.focus()
    }
  }, [messageSending])

  useEffect(() => {
    const messagesContainer = messagesContainerRef.current
    if (messagesContainer) {
      messagesContainer.scrollTo({
        top: messagesContainer.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [messages])

  useEffect(() => {
    const socket = io({ withCredentials: true })
    socketRef.current = socket

    socket.on('connect', () => setSocketConnected(true))
    socket.on('disconnect', () => setSocketConnected(false))
    socket.on('chat:message', (message) => {
      const selectedUser = selectedUserRef.current
      if (
        selectedUser &&
        (message.sender_id === selectedUser.uuid ||
          message.receiver_id === selectedUser.uuid)
      ) {
        setMessages((currentMessages) =>
          mergeMessages(currentMessages, [message])
        )
      }

      fetch('/api/chat/conversations', {
        credentials: 'include',
        cache: 'no-store',
      })
        .then(async (response) => {
          const data = await response.json()
          if (!response.ok) {
            throw new Error(data.message || 'Failed to refresh conversations')
          }
          setConversations(data.conversations)
        })
        .catch((refreshError) => {
          console.error('Failed to refresh conversations', refreshError)
        })
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadConversations() {
      try {
        const response = await fetch('/api/chat/conversations', {
          credentials: 'include',
          cache: 'no-store',
        })
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.message || 'Failed to load conversations')
        }

        if (!cancelled) {
          setConversations(data.conversations)
          setCurrentUserUuid(data.currentUserUuid)

        const tutorUuid = new URLSearchParams(window.location.search).get(
          'tutor'
        )
        if (tutorUuid) {
          const existingConversation = data.conversations.find(
            (conversation) => conversation.uuid === tutorUuid
          )

          if (existingConversation) {
            selectConversation(existingConversation)
          } else {
            const tutorResponse = await fetch(
              `/api/user/get-tutor-profile?tutor=${encodeURIComponent(tutorUuid)}`,
              { credentials: 'include', cache: 'no-store' }
            )
            const tutorData = await tutorResponse.json()

            if (!tutorResponse.ok) {
              throw new Error(
                tutorData.message || 'Failed to load tutor profile'
              )
            }

            if (!cancelled) {
              selectConversation({
                ...tutorData.tutor,
                email: '',
              })
            }
          }
        }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load conversations')
        }
      } finally {
        if (!cancelled) {
          setConversationsLoading(false)
        }
      }
    }

    loadConversations()
    return () => {
      cancelled = true
    }
  }, [])

  async function selectConversation(user) {
    const requestId = ++messagesRequestId.current
    selectedUserRef.current = user
    setMobileConversationListOpen(false)
    setSelectedUser(user)
    setMessages([])
    setMessageDraft('')
    setMessageSending(false)
    setSendError(null)
    setMessagesLoading(true)
    setError(null)

    try {
      const response = await fetch(
        `/api/chat/messages?user=${encodeURIComponent(user.uuid)}`,
        { credentials: 'include', cache: 'no-store' }
      )
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load messages')
      }

      if (requestId === messagesRequestId.current) {
        setMessages((currentMessages) =>
          mergeMessages(currentMessages, data.messages)
        )
      }
    } catch (err) {
      if (requestId === messagesRequestId.current) {
        setError(err.message || 'Failed to load messages')
      }
    } finally {
      if (requestId === messagesRequestId.current) {
        setMessagesLoading(false)
      }
    }
  }

  async function sendMessage(event) {
    event.preventDefault()
    const message = messageDraft.trim()

    if (!selectedUser || !message || messageSending) {
      return
    }

    const requestId = messagesRequestId.current
    const socket = socketRef.current
    if (!socket?.connected) {
      setSendError('Chat is reconnecting. Please try again in a moment.')
      return
    }

    setMessageSending(true)
    setSendError(null)

    socket.timeout(10000).emit(
      'chat:send',
      { receiverUuid: selectedUser.uuid, message },
      (timeoutError, response) => {
        if (requestId !== messagesRequestId.current) return

        if (timeoutError || !response?.ok) {
          setSendError(
            response?.error || 'Failed to send message. Please try again.'
          )
        } else {
          setMessages((currentMessages) =>
            mergeMessages(currentMessages, [response.message])
          )
          setMessageDraft('')
          focusMessageInputAfterSend.current = true
        }
        setMessageSending(false)
      }
    )
  }

  const mobileConversationListToggle = (
    <button
      type="button"
      onClick={() =>
        setMobileConversationListOpen((isOpen) => !isOpen)
      }
      aria-expanded={mobileConversationListOpen}
      aria-controls="previous-chats-panel"
      aria-label={
        mobileConversationListOpen ? 'Close previous chats' : 'Open previous chats'
      }
      className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:hidden"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        className="h-4 w-4"
      >
        <path
          d="M3 5h14M3 10h14M3 15h14"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      Chats
    </button>
  )

  return (
    <div className="min-h-full w-full bg-linear-to-b from-white via-slate-50 to-white">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10 lg:px-8">

        <div className="relative grid h-[min(75vh,800px)] min-h-[600px] min-w-0 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          {mobileConversationListOpen && (
            <button
              type="button"
              onClick={() => setMobileConversationListOpen(false)}
              aria-label="Close previous chats"
              className="absolute inset-0 z-10 bg-slate-950/20 lg:hidden"
            />
          )}
          <aside
            id="previous-chats-panel"
            className={`absolute inset-y-0 right-0 z-20 w-[min(85vw,320px)] overflow-y-auto rounded-4xl border border-slate-200 bg-white p-5 shadow-xl transition-transform duration-300 lg:relative lg:inset-auto lg:z-auto lg:w-auto lg:translate-x-0 lg:shadow-sm ${
              mobileConversationListOpen
                ? 'translate-x-0'
                : 'invisible translate-x-full lg:visible'
            }`}
          >
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-slate-950">
                Previous chats
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Your recent conversations
              </p>
            </div>

            <div className="mt-4 space-y-2">
              {conversationsLoading ? (
                <p className="px-3 py-4 text-sm text-slate-500">
                  Loading conversations...
                </p>
              ) : conversations.length ? (
                conversations.map((user) => {
                  const isSelected = selectedUser?.uuid === user.uuid

                  return (
                    <button
                      key={user.uuid}
                      type="button"
                      onClick={() => selectConversation(user)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-100'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                        {getInitials(user)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {getDisplayName(user)}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {user.email}
                        </span>
                      </span>
                    </button>
                  )
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No previous chats
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Your conversations will appear here.
                  </p>
                </div>
              )}
            </div>
          </aside>

          <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-4xl border border-slate-200 bg-white shadow-sm">
            {selectedUser ? (
              <>
                <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
                  {mobileConversationListToggle}
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                    {getInitials(selectedUser)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-slate-950">
                      {getDisplayName(selectedUser)}
                    </h2>
                    {selectedUser.email && (
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {selectedUser.email}
                      </p>
                    )}
                  </div>
                  <span
                    className={`ml-auto text-xs ${
                      socketConnected ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                    role="status"
                  >
                    {socketConnected ? 'Connected' : 'Connecting...'}
                  </span>
                </div>

                <div
                  ref={messagesContainerRef}
                  className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5"
                >
                  {error ? (
                    <p role="alert" className="text-sm text-rose-700">
                      {error}
                    </p>
                  ) : messagesLoading ? (
                    <p className="m-auto text-sm text-slate-500">
                      Loading messages...
                    </p>
                  ) : messages.length ? (
                    messages.map((message) => {
                      const sentByCurrentUser =
                        message.sender_id === currentUserUuid

                      return (
                        <div
                          key={message.uuid}
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                            sentByCurrentUser
                              ? 'ml-auto bg-slate-900 text-white'
                              : 'mr-auto bg-slate-100 text-slate-900'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">
                            {message.message}
                          </p>
                          {message.created_at && (
                            <time className="mt-1 block text-xs opacity-70">
                              {new Date(message.created_at).toLocaleString()}
                            </time>
                          )}
                        </div>
                      )
                    })
                  ) : (
                    <p className="m-auto text-sm text-slate-500">
                      No messages in this conversation yet.
                    </p>
                  )}
                </div>

                <form
                  onSubmit={sendMessage}
                  className="shrink-0 border-t border-slate-200 bg-white p-4 sm:p-5"
                >
                  {sendError && (
                    <p role="alert" className="mb-2 text-sm text-rose-700">
                      {sendError}
                    </p>
                  )}
                  <div className="flex items-end gap-3">
                    <label className="sr-only" htmlFor="chat-message">
                      Write a message
                    </label>
                    <textarea
                      ref={messageInputRef}
                      id="chat-message"
                      value={messageDraft}
                      onChange={(event) => setMessageDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (
                          event.key === 'Enter' &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault()
                          event.currentTarget.form?.requestSubmit()
                        }
                      }}
                      maxLength={5000}
                      rows={2}
                      placeholder="Write a message..."
                      disabled={messageSending || messagesLoading}
                      className="max-h-36 min-h-12 flex-1 resize-y rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white focus:ring-2 focus:ring-slate-200 disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={!messageDraft.trim() || messageSending || messagesLoading}
                      className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {messageSending ? (
                        'Sending...'
                      ) : (
                        <>
                          <span>Send</span>
                          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                            <path d="m3 10 14-7-4 14-3-6-7-1Zm7 1 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Press Enter to send, or Shift+Enter for a new line.
                  </p>
                </form>
              </>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col p-3">
                <div className="flex justify-end">
                  {mobileConversationListToggle}
                </div>
                <div className="flex flex-1 items-center justify-center p-3">
                  <div className="max-w-sm text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-7 w-7">
                        <path d="M7 10h10M7 14h6m-1 7-4-4H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5l-4 4Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-slate-950">
                      Choose a chat
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Select a conversation from your previous chats to see its messages.
                    </p>
                    {error && (
                      <p role="alert" className="mt-3 text-sm text-rose-700">
                        {error}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </section>
    </div>
  )
}

export default Chat
