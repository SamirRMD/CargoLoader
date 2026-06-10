
import React from 'react';

interface LoadingStepsProps {
  steps: string[];
}

const LoadingSteps: React.FC<LoadingStepsProps> = ({ steps }) => {
  return (
    <div className="h-full overflow-y-auto bg-brand-surface p-4 rounded-lg">
      <ol className="list-decimal list-inside space-y-3 text-brand-text-primary text-sm">
        {steps.map((step, index) => (
          <li key={index} className="pl-2">{step}</li>
        ))}
      </ol>
    </div>
  );
};

export default LoadingSteps;
