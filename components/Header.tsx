
import React from 'react';
import { RefreshIcon } from './icons';
import { AltradLogo } from './AltradLogo';

interface HeaderProps {
  onReset: () => void;
}

const Header: React.FC<HeaderProps> = ({ onReset }) => {
  return (
    <header className="bg-brand-surface p-2 px-4 shadow-lg flex justify-between items-center">
      <div className="flex items-center gap-3">
        <AltradLogo className="h-10 w-auto" />
        <h1 className="text-xl font-bold text-brand-text-primary hidden sm:block">
          CargoLoad Planner
        </h1>
      </div>
      <button
        onClick={onReset}
        className="p-2 rounded-full text-brand-text-secondary hover:bg-brand-primary hover:text-white transition-colors duration-200"
        aria-label="Reset Application"
      >
        <RefreshIcon className="w-6 h-6" />
      </button>
    </header>
  );
};

export default Header;
