
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { clearChatHistory, getChatHistory, sendChatMessage } from "../api/chat";
import { getMyHousehold } from "../api/households";
import { isLoggedIn } from "../auth";
import Icon from "../components/Icon";
import { WasteBag } from "../components/Illustrations";
import { Spinner } from "../components/ui";

const HISTORY_SENT = 6;
const GUEST_KEY = "ww_guest_chat";
const GUEST_MAX = 50;

const RESIDENT_SUGGESTIONS = [
  "What goes in the organic bag?",
  "Where do I throw old batteries?",
  "When is my next pickup?",
  "How do I earn GreenPoints?",
];

const STAFF_SUGGESTIONS = [
  "How do I record a waste check?",
  "What needs my attention today?",
  "How do I resolve an appeal?",
  "Which wards have no schedule?",
];

function loadGuestLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => m && (m.role === "user" || m.role === "bot") && typeof m.text === "string")
      .slice(-GUEST_MAX);
  } catch {
    return [];
  }
}

function saveGuestLog(log) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(log.filter((m) => !m.isError).slice(-GUEST_MAX)));
  } catch {
    // Ignore storage errors.
  }
}

function Chat({ isStaff }) {
  const loggedIn = isLoggedIn();
  const [personalized, setPersonalized] = useState(false);
  const [input, setInput] = useState("");
  const [log, setLog] = useState(() => (loggedIn ? [] : loadGuestLog()));
  const [historyLoading, setHistoryLoading] = useState(loggedIn);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const suggestions = isStaff ? STAFF_SUGGESTIONS : RESIDENT_SUGGESTIONS;
  const recentQuestions = [...new Set(log.filter((m) => m.role === "user").map((m) => m.text))].slice(-5).reverse();

  useEffect(() => {
    if (!loggedIn) return;
    setHistoryLoading(true);
    getChatHistory()
      .then((messages) =>
        setLog(messages.map((m) => ({ role: m.role === "user" ? "user" : "bot", text: m.content })))
      )
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [loggedIn]);

  useEffect(() => {
    if (!loggedIn || isStaff) return;
    getMyHousehold()
      .then((household) => setPersonalized(!!household))
      .catch(() => setPersonalized(false));
  }, [loggedIn, isStaff]);

  useEffect(() => {
    if (!loggedIn) saveGuestLog(log);
  }, [log, loggedIn]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [log, loading, historyLoading]);

  const send = async (text) => {
    const userMsg = text.trim();
    if (!userMsg || loading || historyLoading) return;

    const history = log
      .filter((m) => !m.isError)
      .slice(-HISTORY_SENT)
      .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));

    setLog((prev) => [...prev, { role: "user", text: userMsg }]);
    setLoading(true);
    try {
      const reply = await sendChatMessage(userMsg, history);
      setLog((prev) => [...prev, { role: "bot", text: reply }]);
    } catch (err) {
      const message =
        err.response?.status === 429
          ? "You're sending messages too quickly. Wait a few seconds and try again."
          : err.response?.data?.error || "Couldn't reach the assistant. Please try again.";
      setLog((prev) => [...prev, { role: "bot", text: message, isError: true }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = input;
    setInput("");
    send(text);
  };

  const handleClear = async () => {
    if (!log.length || loading || !window.confirm("Clear this conversation?")) return;
    try {
      if (loggedIn) await clearChatHistory();
      else localStorage.removeItem(GUEST_KEY);
      setLog([]);
    } catch {
      // Keep the conversation if clearing failed.
    }
  };

  return (
    <div className="page-container ww-chat-page">
      <div className="ww-chat-layout">
        <aside className="ww-chat-sidebar">
          <button type="button" className="ww-chat-new" onClick={handleClear} disabled={!log.length || loading}>
            <Icon name="message" size={19} />
            <span>New chat</span>
          </button>

          <div className="ww-chat-sidebar-heading">Recent questions</div>
          {recentQuestions.length ? (
            <div className="ww-chat-recent-list">
              {recentQuestions.map((question, index) => (
                <button key={`${question}-${index}`} type="button" className="ww-chat-recent" onClick={() => send(question)} disabled={loading || historyLoading}>
                  <Icon name="message" size={17} />
                  <span>{question}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="ww-chat-sidebar-empty">Your recent questions will appear here.</p>
          )}

          <div className="ww-chat-sidebar-footer">
            <span className="ww-chat-leaf-mark"><Icon name="check" size={17} /></span>
            <p>Greener Lalitpur,<br />Happier Tomorrow</p>
          </div>
        </aside>

        <main className="ww-chat-main">
          <section className="ww-chat-hero">
            <div className="ww-chat-hero-art" aria-hidden="true">
              {isStaff ? (
                <div className="ww-chat-staff-art"><Icon name="clipboard" size={58} /></div>
              ) : (
                <div className="ww-chat-bags">
                  <WasteBag kind="organic" />
                  <WasteBag kind="dry" />
                  <WasteBag kind="special" />
                </div>
              )}
            </div>
            <div className="ww-chat-hero-copy">
              <span className="ww-chat-kicker">{isStaff ? "YOUR WORK ASSISTANT" : "YOUR WASTE MANAGEMENT GUIDE"}</span>
              <h1>{isStaff ? "Hello, Waste Warrior!" : "Namaste! How can I help?"}</h1>
              <p>
                {isStaff
                  ? "Get help with daily tasks, household records and ward activities."
                  : "Ask me about waste sorting, collection schedules, subscriptions and GreenPoints."}
              </p>
              {isStaff ? (
                <span className="ww-chat-hero-note">Here to make your work easier.</span>
              ) : (
                <span className="ww-chat-hero-note">Small steps make a cleaner community.</span>
              )}
            </div>
            <span className="ww-chat-hero-spark ww-chat-spark-one" />
            <span className="ww-chat-hero-spark ww-chat-spark-two" />
          </section>

          <section className="ww-chat-conversation">
            <div className="ww-chat-conversation-heading">
              <div>
                <span className="ww-chat-heading-icon"><Icon name="message" size={19} /></span>
                <h2>Your conversation</h2>
              </div>
              {log.length > 0 && (
                <button type="button" className="ww-chat-clear" onClick={handleClear} disabled={loading}>
                  <Icon name="x" size={16} /> Clear chat
                </button>
              )}
            </div>

            <div className={`ww-chat-messages ${log.length === 0 ? "is-empty" : ""}`} aria-live="polite">
              {historyLoading && <div className="ww-chat-loading"><Spinner label="Loading your chat..." /></div>}

              {!historyLoading && log.length === 0 && (
                <div className="ww-chat-welcome">
                  <div className="ww-chat-welcome-icon"><Icon name={isStaff ? "clipboard" : "message"} size={25} /></div>
                  <h3>{isStaff ? "What do you need help with?" : "Not sure where something goes?"}</h3>
                  <p>{isStaff ? "Choose a question below or type your own." : "Ask away. I'm here to help you make the right waste decisions."}</p>
                </div>
              )}

              {log.map((msg, i) => (
                <div key={i} className={`ww-chat-message-row ${msg.role === "user" ? "from-user" : "from-bot"}`}>
                  {msg.role !== "user" && <span className="ww-chat-avatar"><Icon name="message" size={17} /></span>}
                  <div className={`ww-chat-bubble ${msg.role === "user" ? "user-bubble" : "bot-bubble"} ${msg.isError ? "error-bubble" : ""}`}>
                    {msg.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="ww-chat-message-row from-bot">
                  <span className="ww-chat-avatar"><Icon name="message" size={17} /></span>
                  <div className="ww-chat-bubble bot-bubble ww-chat-typing">Thinking<span>.</span><span>.</span><span>.</span></div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {!historyLoading && log.length === 0 && (
              <div className="ww-chat-prompts">
                <div className="ww-chat-prompts-heading"><span>✦</span> Not sure what to ask?</div>
                <div className="ww-chat-prompt-grid">
                  {suggestions.map((s, index) => (
                    <button key={s} type="button" className="ww-chat-prompt" onClick={() => send(s)} disabled={loading}>
                      <span className={`ww-chat-prompt-number prompt-${index + 1}`}>{["01", "02", "03", "04"][index]}</span>
                      <span>{s}</span>
                      <span className="ww-chat-prompt-arrow">↗</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="ww-chat-input-form">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your question..."
                aria-label="Your message"
                maxLength={1000}
                disabled={historyLoading}
              />
              <button type="submit" aria-label="Send message" disabled={loading || historyLoading || !input.trim()}>
                <span>Send</span><span className="ww-chat-send-arrow">➤</span>
              </button>
            </form>
            <p className="ww-chat-note">
              {isStaff
                ? "Your assistant uses today's work summary to help answer your questions."
                : loggedIn
                  ? personalized
                    ? "Your chat is saved to your account and personalized to your household."
                    : "Your chat is saved to your account. Register your household for personalized pickup and points information."
                  : "Your chat is saved on this device only. Log in to keep your chats on your account."}
              {!loggedIn && !isStaff && <> <Link to="/login">Log in</Link></>}
              {loggedIn && !isStaff && !personalized && <> <Link to="/onboarding">Register household</Link></>}
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}

export default Chat;
