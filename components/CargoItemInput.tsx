
import React from 'react';
import { CargoItem } from '../types';
import { TrashIcon } from './icons';

interface CargoItemInputProps {
  item: CargoItem;
  onChange: (id: string, updatedItem: Partial<CargoItem>) => void;
  onRemove: (id: string) => void;
}

const CargoItemInput: React.FC<CargoItemInputProps> = ({ item, onChange, onRemove }) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const isNumeric = ['l', 'w', 'h', 'weight', 'quantity'].includes(name);
    onChange(item.id, { [name]: type === 'checkbox' ? checked : isNumeric ? parseFloat(value) || 0 : value });
  };
  
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(item.id, { name: e.target.value });
  };

  return (
    <div className="bg-brand-surface p-4 rounded-lg border border-brand-border">
      <div className="flex justify-between items-center mb-3">
        <input
          type="text"
          value={item.name}
          onChange={handleNameChange}
          className="bg-transparent text-lg font-semibold text-brand-accent focus:outline-none"
          placeholder="Item Name"
        />
        <button onClick={() => onRemove(item.id)} className="text-red-400 hover:text-red-600 transition">
          <TrashIcon className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-x-3 gap-y-3">
        <div>
          <label className="text-xs text-brand-text-secondary">L (cm)</label>
          <input type="number" name="l" value={item.l} onChange={handleInputChange} className="w-full bg-brand-input border-brand-border rounded p-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-brand-text-secondary">W (cm)</label>
          <input type="number" name="w" value={item.w} onChange={handleInputChange} className="w-full bg-brand-input border-brand-border rounded p-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-brand-text-secondary">H (cm)</label>
          <input type="number" name="h" value={item.h} onChange={handleInputChange} className="w-full bg-brand-input border-brand-border rounded p-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-brand-text-secondary">Weight (kg)</label>
          <input type="number" name="weight" value={item.weight} onChange={handleInputChange} className="w-full bg-brand-input border-brand-border rounded p-2 text-sm" />
        </div>
        <div className="col-span-2">
          <label className="text-xs text-brand-text-secondary">Quantity</label>
          <input type="number" name="quantity" value={item.quantity} onChange={handleInputChange} className="w-full bg-brand-input border-brand-border rounded p-2 text-sm" />
        </div>
      </div>
      <div className="flex items-center space-x-4 mt-3">
        <label className="flex items-center text-sm text-brand-text-secondary cursor-pointer">
          <input type="checkbox" name="stackable" checked={item.stackable} onChange={handleInputChange} className="mr-2 h-4 w-4 rounded bg-brand-input border-brand-border text-brand-primary focus:ring-brand-primary" />
          Stackable
        </label>
        <label className="flex items-center text-sm text-brand-text-secondary cursor-pointer">
          <input type="checkbox" name="rotatable" checked={item.rotatable} onChange={handleInputChange} className="mr-2 h-4 w-4 rounded bg-brand-input border-brand-border text-brand-primary focus:ring-brand-primary" />
          Rotatable
        </label>
      </div>
    </div>
  );
};

export default CargoItemInput;
