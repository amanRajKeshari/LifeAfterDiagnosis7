'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Loader2, Sparkles, User, Bot, AlertTriangle } from 'lucide-react';

export default function Chatbot() {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<{ role: 'user' | 'model'; content: string }[]>([
        { role: 'model', content: "Hello! I'm the BloodBridge AI Assistant. I can help you with questions about blood donation availability, conditions, or platform instructions! How can I help today?" }
    ]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Auto-scroll to bottom
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        if (isOpen) scrollToBottom();
    }, [messages, isOpen, loading]);

    const handleSendMessage = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!input.trim() || loading) return;

        const userText = input.trim();
        setInput('');
        setMessages(prev => [...prev, { role: 'user', content: userText }]);
        setLoading(true);
        setErrorMsg('');

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: [...messages, { role: 'user', content: userText }] })
            });

            const data = await res.json();
            
            if (!res.ok) {
                if (res.status === 400 && data.message?.includes('GEMINI_API_KEY')) {
                    setErrorMsg("Please add your GEMINI_API_KEY to your .env.local file to use the chatbot!");
                } else {
                    setErrorMsg(data.message || "Something went wrong communicating with the AI.");
                }
                setMessages(prev => [...prev, { role: 'model', content: "Sorry, I couldn't process your request." }]);
            } else {
                setMessages(prev => [...prev, { role: 'model', content: data.reply }]);
            }
        } catch (error: any) {
            console.error("Chatbot Error:", error);
            setErrorMsg("Network error trying to reach AI. Ensure your local server is running.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="relative z-[100] font-sans">
            {/* Nav Bar Button - sits next to Login Portal */}
            <motion.button
                onClick={() => setIsOpen(true)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="hidden md:flex items-center gap-2 bg-[#FF2E63]/10 hover:bg-[#FF2E63]/20 border border-[#FF2E63]/30 text-[#FF2E63] px-4 py-2 rounded-full transition-all duration-300 font-medium tracking-wide shadow-[0_0_15px_rgba(255,46,99,0.2)]"
            >
                <Sparkles size={16} className="animate-pulse" />
                <span>AI Assistant</span>
            </motion.button>

            {/* Floating Mobile Button */}
            <motion.button
                onClick={() => setIsOpen(true)}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                className={`md:hidden fixed bottom-6 right-6 p-4 rounded-full bg-[#FF2E63] text-white shadow-[0_4px_20px_rgba(255,46,99,0.5)] z-50 ${isOpen ? 'hidden' : 'flex'}`}
            >
                <MessageCircle size={24} />
            </motion.button>

            {/* Chatbot Window Popup */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 20, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 20, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="fixed bottom-0 right-0 md:bottom-24 md:right-8 w-full md:w-[400px] h-[80vh] md:h-[600px] max-h-screen bg-[#0A0A0F]/95 backdrop-blur-xl border border-white/10 md:rounded-2xl rounded-t-2xl shadow-2xl flex flex-col overflow-hidden z-[9999]"
                    >
                        {/* Chat Header */}
                        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/40">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-[#FF2E63]/20 rounded-lg">
                                    <Bot size={20} className="text-[#FF2E63]" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-white tracking-tight">BloodBridge AI</h3>
                                    <p className="text-xs text-green-400 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" /> Online
                                    </p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setIsOpen(false)}
                                className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Error Banner */}
                        {errorMsg && (
                            <div className="p-3 bg-red-500/10 border-b border-red-500/20 text-red-400 text-xs font-medium flex items-start gap-2">
                                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                                <p>{errorMsg}</p>
                            </div>
                        )}

                        {/* Chat Messages */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
                            {messages.map((msg, i) => (
                                <motion.div 
                                    key={i}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className={`flex items-end gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    {msg.role === 'model' && (
                                        <div className="w-8 h-8 rounded-full bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
                                            <Bot size={14} className="text-[#08D9D6]" />
                                        </div>
                                    )}
                                    <div 
                                        className={`max-w-[80%] p-3 rounded-2xl text-sm leading-relaxed ${
                                            msg.role === 'user' 
                                                ? 'bg-[#FF2E63] text-white rounded-br-sm shadow-[0_4px_15px_rgba(255,46,99,0.3)]' 
                                                : 'bg-white/5 text-white/90 border border-white/5 rounded-bl-sm'
                                        }`}
                                    >
                                        {msg.content}
                                    </div>
                                </motion.div>
                            ))}
                            {loading && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-end gap-2 text-white/50">
                                    <div className="w-8 h-8 rounded-full bg-black/40 border border-white/10 flex items-center justify-center">
                                        <Loader2 size={14} className="animate-spin text-[#08D9D6]" />
                                    </div>
                                    <div className="p-3 bg-white/5 rounded-2xl rounded-bl-sm text-sm flex gap-1 items-center">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#08D9D6]/50 animate-bounce" style={{ animationDelay: '0ms' }} />
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#08D9D6]/50 animate-bounce" style={{ animationDelay: '150ms' }} />
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#08D9D6]/50 animate-bounce" style={{ animationDelay: '300ms' }} />
                                    </div>
                                </motion.div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input Area */}
                        <form onSubmit={handleSendMessage} className="p-4 bg-black/40 border-t border-white/10">
                            <div className="relative flex items-center">
                                <input
                                    type="text"
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    placeholder="Ask anything..."
                                    className="w-full bg-white/5 border border-white/10 rounded-full pl-5 pr-12 py-3 text-sm text-white focus:outline-none focus:border-[#FF2E63]/50 focus:ring-1 focus:ring-[#FF2E63]/50 transition-all placeholder:text-white/30"
                                    disabled={loading}
                                />
                                <button
                                    type="submit"
                                    disabled={!input.trim() || loading}
                                    className="absolute right-2 p-2 rounded-full bg-[#FF2E63] text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#ff1a53] transition-colors"
                                >
                                    <Send size={14} className={input.trim() && !loading ? "translate-x-0.5" : ""} />
                                </button>
                            </div>
                        </form>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
