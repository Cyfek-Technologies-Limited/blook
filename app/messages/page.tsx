"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiRequest } from "@/app/lib/api";
import { fetchOnboardingStatus, formatDateTime } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

type Conversation = {
  id: string;
  updatedAt: string;
  participants: { user: { id: string; name: string; username: string; image: string | null } }[];
  messages: { id: string; content: string; senderId: string; createdAt: string }[];
};

type Message = {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
  sender?: { id: string; name: string; username: string; image: string | null };
};

export default function MessagesPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <MessagesContent />
      </CustomerShell>
    </AccountGate>
  );
}

function MessagesContent() {
  const [meId, setMeId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchOnboardingStatus(),
      apiRequest<Conversation[]>("/v1/conversations?limit=30"),
    ])
      .then(([status, result]) => {
        if (cancelled) return;
        setMeId(status.user.id);
        setConversations(result.data);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your messages.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    setThreadLoading(true);
    apiRequest<Message[]>(`/v1/conversations/${encodeURIComponent(activeId)}/messages?limit=50`)
      .then((result) => {
        if (!cancelled) setMessages([...result.data].reverse());
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load this conversation.");
      })
      .finally(() => {
        if (!cancelled) setThreadLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const otherName = (conversation: Conversation) => {
    const others = conversation.participants.filter((participant) => participant.user.id !== meId).map((participant) => participant.user.name);
    return others.length ? others.join(", ") : "Blook conversation";
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !activeId) return;
    setSending(true);
    setError("");
    try {
      const result = await apiRequest<Message>(`/v1/conversations/${encodeURIComponent(activeId)}/messages`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      setMessages((current) => [...current, result.data]);
      setDraft("");
      setConversations((current) => current.map((conversation) => (conversation.id === activeId
        ? { ...conversation, updatedAt: new Date().toISOString(), messages: [{ id: result.data.id, content: result.data.content, senderId: result.data.senderId, createdAt: result.data.createdAt }] }
        : conversation)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-stack">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-block" />
      </div>
    );
  }

  return (
    <>
      {error && <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
      {conversations.length === 0 ? (
        <div className="panel">
          <div className="empty-box">
            <span className="empty-box-icon"><Icon name="message" size={22} /></span>
            <h3>No conversations yet</h3>
            <p>When you message a professional or a salon sends you a message, your conversation will appear here.</p>
          </div>
        </div>
      ) : (
        <div className="conversation-layout">
          <div className="conversation-list" role="listbox" aria-label="Conversations">
            {conversations.map((conversation) => {
              const last = conversation.messages[0];
              return (
                <button key={conversation.id} type="button" role="option" aria-selected={activeId === conversation.id} className={`conversation-item${activeId === conversation.id ? " active" : ""}`} onClick={() => { setActiveId(conversation.id); setMessages([]); }}>
                  <div className="avatar avatar-sm">{otherName(conversation).slice(0, 1).toUpperCase()}</div>
                  <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                    <p className="row-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{otherName(conversation)}</p>
                    <p className="row-meta" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{last?.content ?? "No messages yet"}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <section className="panel">
            {!activeId ? (
              <div className="empty-box">
                <span className="empty-box-icon"><Icon name="message" size={21} /></span>
                <h3>Choose a conversation</h3>
                <p>Select a conversation on the left to read and reply to messages.</p>
              </div>
            ) : (
              <div className="thread">
                <div>
                  <div className="panel-head" style={{ marginBottom: 8 }}>
                    <h2>{otherName(conversations.find((item) => item.id === activeId) ?? conversations[0]!)}</h2>
                  </div>
                  {threadLoading ? (
                    <div className="loading-stack"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" /></div>
                  ) : messages.length === 0 ? (
                    <p className="field-hint">No messages in this conversation yet. Say hello below.</p>
                  ) : (
                    <div className="thread-messages">
                      {messages.map((message) => (
                        <div key={message.id} className={`bubble${message.senderId === meId ? " mine" : ""}`}>
                          {message.content}
                          <small>{formatDateTime(message.createdAt)}</small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <form className="thread-compose" onSubmit={(event) => void send(event)}>
                  <input value={draft} maxLength={4000} placeholder="Write a message…" aria-label="Write a message" onChange={(event) => setDraft(event.target.value)} />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={sending || !draft.trim()}>{sending ? "Sending…" : "Send"}</button>
                </form>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
