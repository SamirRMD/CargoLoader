
import React, { useState, useCallback } from 'react';
import { Container, CargoItem, LoadingPlan, ChatMessage, AppStatus, AppChat } from './types';
import { CONTAINER_TYPES, INITIAL_CARGO_ITEMS } from './constants';
import { createInitialPlan, refinePlanWithChat, parseCargoList } from './services/solverService';
import Header from './components/Header';
import ConfigurationPanel from './components/ConfigurationPanel';
import LoadingPlanPanel from './components/LoadingPlanPanel';

export default function App() {
  const [containerType, setContainerType] = useState<Container>(CONTAINER_TYPES[0]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>(() => 
    INITIAL_CARGO_ITEMS.map(item => ({...item, id: crypto.randomUUID()}))
  );
  const [loadingPlan, setLoadingPlan] = useState<LoadingPlan | null>(null);
  const [status, setStatus] = useState<AppStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chat, setChat] = useState<AppChat>(null);

  // New states for paste-list feature
  const [inputMode, setInputMode] = useState<'manual' | 'paste'>('manual');
  const [rawItemList, setRawItemList] = useState('');
  const [packingGuidelines, setPackingGuidelines] = useState('');
  const [isParsing, setIsParsing] = useState(false);


  const handleReset = useCallback(() => {
    setContainerType(CONTAINER_TYPES[0]);
    setCargoItems(INITIAL_CARGO_ITEMS.map(item => ({...item, id: crypto.randomUUID()})));
    setLoadingPlan(null);
    setStatus('idle');
    setError(null);
    setChatHistory([]);
    setChat(null);
    setInputMode('manual');
    setRawItemList('');
    setPackingGuidelines('');
    setIsParsing(false);
  }, []);

  const handleParseList = useCallback(async () => {
    if (!rawItemList.trim()) return;
    setIsParsing(true);
    setError(null);
    try {
      const parsedItems = await parseCargoList(rawItemList, packingGuidelines);
      const itemsWithIds = parsedItems.map(item => ({
        ...{ stackable: true, rotatable: true, ...item }, // ensure defaults
        id: crypto.randomUUID()
      }));
      setCargoItems(itemsWithIds);
      setInputMode('manual'); // Switch to manual view to show results and allow editing
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : "Failed to parse the item list. Please check the format or try again.");
      // Don't switch view on error
    } finally {
      setIsParsing(false);
    }
  }, [rawItemList, packingGuidelines]);

  const handleGeneratePlan = useCallback(async () => {
    setStatus('loading');
    setError(null);
    setLoadingPlan(null);
    setChatHistory([]);
    
    try {
      const { plan, chat } = await createInitialPlan(containerType, cargoItems, packingGuidelines);
      setLoadingPlan(plan);
      setChat(chat);
      setStatus('success');
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : "An unknown error occurred. Please check the console.");
      setStatus('error');
    }
  }, [containerType, cargoItems, packingGuidelines]);

  const handleRefinePlan = useCallback(async (message: string) => {
    if (!chat || !loadingPlan) return;

    setStatus('chatting');
    setError(null);
    const updatedHistory: ChatMessage[] = [...chatHistory, { role: 'user', text: message }];
    setChatHistory(updatedHistory);

    try {
        const refinedPlanText = await refinePlanWithChat(chat, updatedHistory, message, containerType, cargoItems, loadingPlan, packingGuidelines);
        const refinedPlan = JSON.parse(refinedPlanText);
        
        setLoadingPlan(refinedPlan);
        setChatHistory(prev => [...prev, { role: 'model', text: refinedPlan.summary }]);
        setStatus('success');
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : "Failed to refine the plan. Please try a different prompt.";
        setError(errorMessage);
        setChatHistory(prev => prev.slice(0, -1)); // Remove user message on failure
        setStatus('error');
    }
  }, [chat, loadingPlan, chatHistory, containerType, cargoItems, packingGuidelines]);

  const handleCargoChange = useCallback((id: string, updatedItem: Partial<CargoItem>) => {
    setCargoItems(prevItems =>
      prevItems.map(item => (item.id === id ? { ...item, ...updatedItem } : item))
    );
  }, []);

  const handleAddItem = useCallback((itemTemplate?: Omit<CargoItem, 'id'>) => {
    const newItem = itemTemplate
      ? { ...itemTemplate, id: crypto.randomUUID() }
      : {
          id: crypto.randomUUID(),
          name: 'New Item', l: 50, w: 50, h: 50,
          weight: 10, quantity: 1,
          stackable: true, rotatable: false,
        };
    setCargoItems(prev => [...prev, newItem]);
  }, []);

  const handleRemoveItem = useCallback((id: string) => {
    setCargoItems(prev => prev.filter(item => item.id !== id));
  }, []);
  
  return (
    <div className="min-h-screen bg-brand-background flex flex-col">
      <Header onReset={handleReset} />
      <main className="flex-grow p-4 md:p-8 grid grid-cols-1 xl:grid-cols-2 gap-8">
        <ConfigurationPanel
          containerType={containerType}
          onContainerTypeChange={setContainerType}
          cargoItems={cargoItems}
          onCargoChange={handleCargoChange}
          onAddItem={handleAddItem}
          onRemoveItem={handleRemoveItem}
          onGeneratePlan={handleGeneratePlan}
          isLoading={status === 'loading'}
          inputMode={inputMode}
          onInputModeChange={setInputMode}
          rawItemList={rawItemList}
          onRawItemListChange={setRawItemList}
          packingGuidelines={packingGuidelines}
          onPackingGuidelinesChange={setPackingGuidelines}
          onParseList={handleParseList}
          isParsing={isParsing}
        />
        <LoadingPlanPanel
          status={status}
          error={error}
          plan={loadingPlan}
          container={containerType}
          cargoItems={cargoItems}
          chatHistory={chatHistory}
          onRefinePlan={handleRefinePlan}
        />
      </main>
    </div>
  );
}
