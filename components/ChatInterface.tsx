import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage } from '../types';
import { SendIcon } from './icons';

interface ChatInterfaceProps {
  history: ChatMessage[];
  onSendMessage: (message: string) => void;
  isLoading: boolean;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ history, onSendMessage, isLoading }) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [history]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  return (
    <div className="bg-brand-surface p-4 rounded-lg flex flex-col flex-shrink-0">
      <p className="text-sm font-semibold mb-2 text-brand-text-secondary flex-shrink-0">Refine Plan</p>
      <div className="overflow-y-auto mb-3 pr-2 text-sm space-y-3 max-h-20">
        {history.map((msg, index) => (
          <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${msg.role === 'user' ? 'bg-brand-primary text-white' : 'bg-brand-input text-brand-text-primary'}`}>
              <p>{msg.text}</p>
            </div>
          </div>
        ))}
        {isLoading && history[history.length - 1]?.role === 'user' && (
             <div className="flex justify-start">
                <div className="max-w-xs lg:max-w-md px-4 py-2 rounded-lg bg-brand-input text-brand-text-primary">
                    <div className="flex items-center space-x-2">
                        <div className="w-2 h-2 bg-brand-secondary rounded-full animate-pulse"></div>
                        <div className="w-2 h-2 bg-brand-secondary rounded-full animate-pulse" style={{animationDelay: '0.2s'}}></div>
                        <div className="w-2 h-2 bg-brand-secondary rounded-full animate-pulse" style={{animationDelay: '0.4s'}}></div>
                    </div>
                </div>
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <form onSubmit={handleSubmit} className="flex items-center gap-2 flex-shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g., Put all heavy items on the floor"
          className="flex-grow bg-brand-input border border-brand-border rounded-lg p-2 focus:ring-1 focus:ring-brand-primary focus:outline-none text-sm"
          disabled={isLoading}
        />
        <button type="submit" disabled={isLoading} className="bg-brand-primary p-2 rounded-full text-white hover:bg-brand-secondary transition disabled:bg-gray-500">
          <SendIcon className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
};

export default ChatInterface;