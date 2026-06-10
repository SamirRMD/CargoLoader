
import React, { useState } from 'react';
import { Container, CargoItem } from '../types';
import { CONTAINER_TYPES, CARGO_ITEM_TEMPLATES } from '../constants';
import CargoItemInput from './CargoItemInput';
import { PlusIcon, CloseIcon } from './icons';

interface ConfigurationPanelProps {
  containerType: Container;
  onContainerTypeChange: (container: Container) => void;
  cargoItems: CargoItem[];
  onCargoChange: (id: string, updatedItem: Partial<CargoItem>) => void;
  onAddItem: (itemTemplate?: Omit<CargoItem, 'id'>) => void;
  onRemoveItem: (id: string) => void;
  onGeneratePlan: () => void;
  isLoading: boolean;
  inputMode: 'manual' | 'paste';
  onInputModeChange: (mode: 'manual' | 'paste') => void;
  rawItemList: string;
  onRawItemListChange: (value: string) => void;
  packingGuidelines: string;
  onPackingGuidelinesChange: (value: string) => void;
  onParseList: () => void;
  isParsing: boolean;
}

const ConfigurationPanel: React.FC<ConfigurationPanelProps> = ({
  containerType,
  onContainerTypeChange,
  cargoItems,
  onCargoChange,
  onAddItem,
  onRemoveItem,
  onGeneratePlan,
  isLoading,
  inputMode,
  onInputModeChange,
  rawItemList,
  onRawItemListChange,
  packingGuidelines,
  onPackingGuidelinesChange,
  onParseList,
  isParsing,
}) => {
  const [isAdding, setIsAdding] = useState(false);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedContainer = CONTAINER_TYPES.find(c => c.name === e.target.value);
    if (selectedContainer) {
      onContainerTypeChange(selectedContainer);
    }
  };

  const handleAddFromTemplate = (template: Omit<CargoItem, 'id'>) => {
    onAddItem(template);
    setIsAdding(false);
  };

  const handleAddCustom = () => {
    onAddItem(); // No template, creates a default new item
    setIsAdding(false);
  };

  return (
    <div className="bg-brand-panel p-6 rounded-lg shadow-2xl flex flex-col h-full">
      <h2 className="text-2xl font-bold mb-6 text-brand-secondary">Configuration</h2>

      <div className="mb-6">
        <label htmlFor="containerType" className="block text-sm font-medium text-brand-text-secondary mb-2">
          Container Type
        </label>
        <select
          id="containerType"
          value={containerType.name}
          onChange={handleSelectChange}
          className="w-full bg-brand-input border border-brand-border rounded-md p-3 focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition"
        >
          {CONTAINER_TYPES.map(c => (
            <option key={c.name} value={c.name}>{c.name}</option>
          ))}
        </select>
        <p className="text-xs text-brand-text-secondary mt-2">
          Dimensions: {containerType.l} x {containerType.w} x {containerType.h} cm
          <br />
          Max Weight: {containerType.maxWeight.toLocaleString()} kg
        </p>
      </div>

      <h3 className="text-xl font-semibold mb-4 text-brand-secondary">Cargo Items</h3>
      
      <div className="flex bg-brand-input p-1 rounded-lg mb-4">
        <button onClick={() => onInputModeChange('manual')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition ${inputMode === 'manual' ? 'bg-brand-primary text-white' : 'text-brand-text-secondary hover:bg-brand-surface'}`}>
          Manual Entry
        </button>
        <button onClick={() => onInputModeChange('paste')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition ${inputMode === 'paste' ? 'bg-brand-primary text-white' : 'text-brand-text-secondary hover:bg-brand-surface'}`}>
          Paste List
        </button>
      </div>

      <div className="flex-grow overflow-y-auto pr-2">
        {inputMode === 'manual' ? (
          <div className="space-y-4">
            {cargoItems.map(item => (
              <CargoItemInput
                key={item.id}
                item={item}
                onChange={onCargoChange}
                onRemove={onRemoveItem}
              />
            ))}
             {isAdding ? (
              <div className="mt-4 p-4 bg-brand-input rounded-lg border border-brand-border">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="font-semibold text-brand-accent">Add from template</h4>
                  <button onClick={() => setIsAdding(false)} className="text-brand-text-secondary hover:text-white" aria-label="Close add item menu">
                    <CloseIcon className="w-5 h-5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {CARGO_ITEM_TEMPLATES.map(template => (
                    <button key={template.name} onClick={() => handleAddFromTemplate(template)} className="p-2 bg-brand-surface hover:bg-brand-primary transition rounded-md">
                      {template.name}
                    </button>
                  ))}
                  <button onClick={handleAddCustom} className="p-2 bg-brand-surface hover:bg-brand-primary transition rounded-md col-span-2">
                      + Custom New Item
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setIsAdding(true)}
                className="mt-2 flex items-center justify-center gap-2 w-full text-center p-2 border-2 border-dashed border-brand-border hover:bg-brand-input transition rounded-md text-brand-text-secondary"
              >
                <PlusIcon className="w-5 h-5" />
                Add Item Type
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col space-y-4">
            <div>
                <label htmlFor="itemListPaste" className="block text-sm font-medium text-brand-text-secondary mb-2">
                  Paste Item List
                </label>
                <textarea 
                  id="itemListPaste" 
                  rows={10} 
                  className="w-full bg-brand-input border border-brand-border rounded-md p-3 text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition"
                  placeholder="e.g., '2x Large Box (120x80x60cm, 25kg)' or 'Steel Stillage, 100x100x70 cm, 500kg, 5 units'"
                  value={rawItemList}
                  onChange={e => onRawItemListChange(e.target.value)}
                  disabled={isParsing}
                />
            </div>
            <div>
                <label htmlFor="packingGuidelines" className="block text-sm font-medium text-brand-text-secondary mb-2">
                  Packing Guidelines (Optional)
                </label>
                <textarea
                    id="packingGuidelines"
                    rows={5}
                    className="w-full bg-brand-input border border-brand-border rounded-md p-3 text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition"
                    placeholder="e.g., 'Fragile items on top.' 'Keep electronics separate from liquids.'"
                    value={packingGuidelines}
                    onChange={e => onPackingGuidelinesChange(e.target.value)}
                    disabled={isParsing}
                />
            </div>
            <button onClick={onParseList} disabled={isParsing || !rawItemList.trim()} className="w-full bg-brand-secondary text-white font-bold py-3 px-4 rounded-lg hover:bg-brand-accent transition-colors duration-300 disabled:bg-gray-500 disabled:cursor-not-allowed flex items-center justify-center">
              {isParsing && <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>}
              {isParsing ? 'Parsing...' : 'Parse List & Create Items'}
            </button>
          </div>
        )}
      </div>
      
      <button
        onClick={onGeneratePlan}
        disabled={isLoading || isAdding || isParsing || inputMode === 'paste' || cargoItems.length === 0}
        className="w-full mt-6 bg-brand-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-brand-secondary transition-colors duration-300 disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center justify-center"
      >
        {isLoading ? (
          <>
            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Generating Plan...
          </>
        ) : 'Generate New Plan'}
      </button>
    </div>
  );
};

export default ConfigurationPanel;
