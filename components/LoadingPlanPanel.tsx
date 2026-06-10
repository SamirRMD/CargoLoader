
import React, { useState, useRef } from 'react';
import { AppStatus, LoadingPlan, Container, ChatMessage, ActiveTab, CargoItem } from '../types';
import { WarningIcon } from './icons';
import LoadingSteps from './LoadingSteps';
import Visualization3D from './Visualization3D';
import ChatInterface from './ChatInterface';
import PrintButtons from './PrintButtons';

interface LoadingPlanPanelProps {
  status: AppStatus;
  error: string | null;
  plan: LoadingPlan | null;
  container: Container;
  cargoItems: CargoItem[];
  chatHistory: ChatMessage[];
  onRefinePlan: (message: string) => void;
}

const LoadingPlanPanel: React.FC<LoadingPlanPanelProps> = ({ status, error, plan, container, cargoItems, chatHistory, onRefinePlan }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('3d');
  const visualElementRef = useRef<HTMLDivElement>(null);
  const [pdfRenderConfig, setPdfRenderConfig] = useState<{ rotation?: { yaw: number, pitch: number }, labels: boolean } | null>(null);

  const renderContent = () => {
    switch (status) {
      case 'idle':
        return (
          <div className="text-center text-brand-text-secondary">
            <h3 className="text-xl font-semibold">Welcome to CargoLoad Planner AI</h3>
            <p className="mt-2">Configure your container and cargo items, then click "Generate New Plan" to see the magic happen.</p>
            <img src="https://storage.googleapis.com/maker-suite-project-files-prod/ai-prompt-v2-1718057235226.png" alt="Cargo illustration" className="mt-6 rounded-lg mx-auto opacity-50" />
          </div>
        );
      case 'loading':
        return (
          <div className="text-center text-brand-text-secondary">
            <div className="flex justify-center items-center mb-4">
              <svg className="animate-spin h-8 w-8 text-brand-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            <h3 className="text-xl font-semibold">Generating Optimal Plan...</h3>
            <p className="mt-2">Our AI is analyzing millions of placements to find the best fit.</p>
          </div>
        );
      case 'error':
        return (
          <div className="text-center text-red-400 bg-red-900/20 p-6 rounded-lg">
            <h3 className="text-xl font-semibold">An Error Occurred</h3>
            <p className="mt-2">{error}</p>
          </div>
        );
      case 'success':
      case 'chatting':
        if (!plan) return null;
        return (
          <div className="flex flex-col h-full">
            <h2 className="text-2xl font-bold mb-4 text-brand-secondary">Loading Plan</h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4 text-center">
                <div className="bg-brand-surface p-3 rounded-lg">
                    <div className="text-2xl font-bold text-green-400">{(plan.volumeUtilizationPercentage || 0).toFixed(1)}%</div>
                    <div className="text-xs text-brand-text-secondary">Volume Used</div>
                </div>
                <div className="bg-brand-surface p-3 rounded-lg">
                    <div className="text-2xl font-bold text-brand-accent">{(plan.totalLoadedWeight || 0).toLocaleString()} kg</div>
                    <div className="text-xs text-brand-text-secondary">Total Weight</div>
                </div>
                <div className="bg-brand-surface p-3 rounded-lg">
                    <div className="text-2xl font-bold text-brand-secondary">{(plan.remainingWeightCapacity || 0).toLocaleString()} kg</div>
                    <div className="text-xs text-brand-text-secondary">Capacity Left</div>
                </div>
            </div>

            <div className="space-y-4 mb-4">
                <div className="bg-brand-surface p-4 rounded-lg">
                    <h3 className="font-semibold text-brand-accent mb-2">Plan Summary</h3>
                    <p className="text-sm text-brand-text-primary">{plan.summary}</p>
                </div>
                <div className="bg-brand-surface p-4 rounded-lg">
                    <h3 className="font-semibold text-brand-accent mb-2">Weight Distribution</h3>
                    <p className="text-sm text-brand-text-primary">{plan.weightDistributionSummary}</p>
                </div>
            </div>

            <PrintButtons 
              plan={plan} 
              container={container} 
              visualElementRef={visualElementRef} 
              activeTab={activeTab}
              onPdfRenderConfigChange={setPdfRenderConfig}
            />

            {plan.unloadedItems && plan.unloadedItems.length > 0 && (
              <div className="bg-yellow-900/30 border-l-4 border-yellow-500 text-yellow-200 p-4 rounded-r-lg mb-4" role="alert">
                <div className="flex">
                  <WarningIcon className="h-6 w-6 text-yellow-400 mr-3" />
                  <div>
                    <p className="font-bold">Insufficient Container Space</p>
                    <ul className="mt-2 list-disc list-inside text-sm">
                      {plan.unloadedItems.map((item, index) => (
                        <li key={index}>
                          {item.quantity}x "{item.name}" - Reason: {item.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
            
            <div className="flex-grow flex flex-col min-h-0">
                <div className="border-b border-brand-border mb-4">
                    <nav className="-mb-px flex space-x-6">
                    <button onClick={() => setActiveTab('3d')} className={`py-3 px-1 border-b-2 font-medium text-sm ${activeTab === '3d' ? 'border-brand-primary text-brand-accent' : 'border-transparent text-brand-text-secondary hover:text-brand-accent'}`}>3D Visualization</button>
                    <button onClick={() => setActiveTab('steps')} className={`py-3 px-1 border-b-2 font-medium text-sm ${activeTab === 'steps' ? 'border-brand-primary text-brand-accent' : 'border-transparent text-brand-text-secondary hover:text-brand-accent'}`}>Loading Steps</button>
                    </nav>
                </div>

                <div className="flex-grow mb-4 min-h-0">
                    {activeTab === 'steps' && <LoadingSteps steps={plan.loadingSteps} />}
                    {activeTab === '3d' && (
                        <div ref={visualElementRef} className="w-full h-full">
                            <Visualization3D 
                              container={container} 
                              loadedItems={plan.loadedItems} 
                              cargoItems={cargoItems}
                              itemSummaryTable={plan.itemSummaryTable} 
                              pdfRenderConfig={pdfRenderConfig}
                            />
                        </div>
                    )}
                </div>

                <ChatInterface 
                    history={chatHistory} 
                    onSendMessage={onRefinePlan} 
                    isLoading={status === 'chatting'} 
                />
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-brand-panel p-6 rounded-lg shadow-2xl flex flex-col h-full justify-center">
      {renderContent()}
    </div>
  );
};

export default LoadingPlanPanel;
