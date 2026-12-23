import React, { useState, useEffect, useRef } from 'react';
import { Send, Bot, User, X, MessageSquarePlus, Trash2 } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: Date;
}

const STARTER_PROMPTS = [
  "How do I create a job posting?",
  "How do I move candidates in the hiring pipeline?",
  "How do I restrict a candidate?",
  "How do I create a recruiter account?",
  "How do approvals work?"
];

const generateId = () => Math.random().toString(36).substring(2, 9);

const AIMentorChatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load from local storage
  useEffect(() => {
    const saved = localStorage.getItem('fluidjobs_ai_mentor_chats');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const corrected = parsed.map((s: any) => ({
          ...s,
          updatedAt: new Date(s.updatedAt),
          messages: s.messages.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }))
        }));
        setSessions(corrected);
        if (corrected.length > 0) {
          setActiveSessionId(corrected[0].id);
        }
      } catch (e) {
        console.error("Failed to parse chats", e);
      }
    }
  }, []);

  // Save to local storage
  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem('fluidjobs_ai_mentor_chats', JSON.stringify(sessions));
    } else {
      localStorage.removeItem('fluidjobs_ai_mentor_chats');
    }
  }, [sessions]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessions, isTyping]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || null;
  const currentMessages = activeSession?.messages || [];

  const startNewChat = () => {
    const newSession: ChatSession = {
      id: generateId(),
      title: 'New Conversation',
      messages: [],
      updatedAt: new Date()
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setShowHistory(false);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const filtered = sessions.filter(s => s.id !== id);
    setSessions(filtered);
    if (activeSessionId === id) {
      setActiveSessionId(filtered.length > 0 ? filtered[0].id : null);
    }
  };

  const updateSessionMessages = (sessionId: string, newMessages: Message[], title?: string) => {
    setSessions(prev => prev.map(session => {
      if (session.id === sessionId) {
        return {
          ...session,
          messages: newMessages,
          title: title || session.title,
          updatedAt: new Date()
        };
      }
      return session;
    }).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()));
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;

    let targetSessionId = activeSessionId;
    let targetMessages = currentMessages;

    if (!targetSessionId) {
      targetSessionId = generateId();
      const newSession: ChatSession = {
        id: targetSessionId,
        title: text.substring(0, 30) + (text.length > 30 ? '...' : ''),
        messages: [],
        updatedAt: new Date()
      };
      setSessions(prev => [newSession, ...prev]);
      setActiveSessionId(targetSessionId);
      targetMessages = [];
    }

    const userMsg: Message = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: new Date()
    };

    const updatedMessages = [...targetMessages, userMsg];
    updateSessionMessages(targetSessionId, updatedMessages, targetMessages.length === 0 ? text.substring(0, 30) : undefined);

    setInputMessage('');
    setIsTyping(true);

    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');

      let userRole = 'Admin';
      try {
        const superadmin = localStorage.getItem('superadmin');
        const sessionUser = sessionStorage.getItem('fluidjobs_user');
        if (superadmin) {
          userRole = 'SuperAdmin';
        } else if (sessionUser) {
          const parsed = JSON.parse(sessionUser);
          userRole = parsed.role || 'Admin';
        }
      } catch (_) {}

      const payloadMessages = updatedMessages.map(m => ({ role: m.role, content: m.content }));

      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ messages: payloadMessages, userRole })
      });
      const data = await response.json();

      if (data.success && data.reply) {
        const aiMsg: Message = {
          id: generateId(),
          role: 'assistant',
          content: data.reply,
          timestamp: new Date()
        };
        updateSessionMessages(targetSessionId, [...updatedMessages, aiMsg]);
      } else {
        const errorMsg: Message = {
          id: generateId(),
          role: 'assistant',
          content: response.status === 401 || response.status === 403
            ? 'Your login has expired. Please log out and log in again to keep chatting.'
            : 'Sorry, I encountered an error processing your request. Please try again.',
          timestamp: new Date()
        };
        updateSessionMessages(targetSessionId, [...updatedMessages, errorMsg]);
      }
    } catch (err) {
      console.error(err);
      const errorMsg: Message = {
        id: generateId(),
        role: 'assistant',
        content: 'Network error. Please try again later.',
        timestamp: new Date()
      };
      updateSessionMessages(targetSessionId!, [...updatedMessages, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputMessage);
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center group"
          aria-label="Open FluidJobs AI"
        >
          <Bot className="w-6 h-6 group-hover:scale-110 transition-transform" />
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[400px] h-[560px] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden animate-slide-in">
          
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-indigo-600 text-white flex-shrink-0">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5" />
              <span className="font-semibold text-sm">FluidJobs AI</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="p-1.5 hover:bg-indigo-500 rounded-lg transition-colors"
                title="Chat history"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
              <button
                onClick={startNewChat}
                className="p-1.5 hover:bg-indigo-500 rounded-lg transition-colors text-xs font-medium"
                title="New chat"
              >
                +
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 hover:bg-indigo-500 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* History Panel */}
          {showHistory && (
            <div className="absolute top-12 left-0 right-0 bottom-0 bg-white z-10 flex flex-col">
              <div className="p-3 border-b border-gray-100 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">Chat History</span>
                <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {sessions.length === 0 ? (
                  <p className="text-xs text-gray-400 italic text-center mt-8">No previous chats</p>
                ) : (
                  sessions.map(session => (
                    <div
                      key={session.id}
                      onClick={() => { setActiveSessionId(session.id); setShowHistory(false); }}
                      className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer group transition-colors ${
                        activeSessionId === session.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="text-sm truncate flex-1">{session.title}</span>
                      <button
                        onClick={(e) => deleteSession(session.id, e)}
                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-opacity p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto">
            {currentMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center">
                <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center mb-4">
                  <Bot className="w-6 h-6 text-indigo-600" />
                </div>
                <h3 className="text-base font-semibold text-gray-900 mb-1">FluidJobs AI</h3>
                <p className="text-xs text-gray-500 mb-4">Ask me anything about using FluidJobs</p>
                <div className="space-y-2 w-full">
                  {STARTER_PROMPTS.slice(0, 3).map((prompt, idx) => (
                    <button
                      key={idx}
                      onClick={() => sendMessage(prompt)}
                      className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-left text-xs text-gray-700 hover:border-indigo-300 hover:bg-indigo-50 transition-all"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-4 px-4 space-y-4">
                {currentMessages.map((msg) => (
                  <div key={msg.id} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'assistant' && (
                      <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-1">
                        <Bot className="w-3.5 h-3.5 text-indigo-600" />
                      </div>
                    )}
                    <div className={`max-w-[80%] rounded-xl px-3 py-2 ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-sm'
                        : 'bg-gray-100 text-gray-800 rounded-tl-sm border border-gray-200'
                    }`}>
                      <div
                        className="text-xs leading-relaxed whitespace-pre-wrap"
                        dangerouslySetInnerHTML={{
                          __html: msg.content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                        }}
                      />
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-1">
                        <User className="w-3.5 h-3.5 text-gray-600" />
                      </div>
                    )}
                  </div>
                ))}
                {isTyping && (
                  <div className="flex gap-2 justify-start">
                    <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-1">
                      <Bot className="w-3.5 h-3.5 text-indigo-600" />
                    </div>
                    <div className="bg-gray-100 border border-gray-200 rounded-xl rounded-tl-sm px-3 py-2.5 flex items-center gap-1">
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input */}
          <div className="p-3 border-t border-gray-200 flex-shrink-0">
            <div className="flex items-end gap-2 bg-gray-50 border border-gray-200 rounded-xl p-2 focus-within:ring-2 focus-within:ring-indigo-100 focus-within:border-indigo-400 transition-all">
              <textarea
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Ask me anything..."
                className="flex-1 max-h-20 min-h-[36px] bg-transparent resize-none outline-none py-1 px-2 text-sm text-gray-700 leading-relaxed"
                rows={1}
              />
              <button
                onClick={() => sendMessage(inputMessage)}
                disabled={!inputMessage.trim() || isTyping}
                className="p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AIMentorChatbot;
