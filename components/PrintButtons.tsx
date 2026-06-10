
import React, { useState } from 'react';
import { LoadingPlan, Container, ActiveTab } from '../types';
import { generateInstructionsPdf, generateLayoutPdf } from '../services/pdfService';
import { PrintIcon } from './icons';
import html2canvas from 'html2canvas';

interface PrintButtonsProps {
  plan: LoadingPlan;
  container: Container;
  visualElementRef: React.RefObject<HTMLDivElement>;
  activeTab: ActiveTab;
  onPdfRenderConfigChange: (config: { rotation?: { yaw: number, pitch: number }, labels: boolean } | null) => void;
}

const PrintButtons: React.FC<PrintButtonsProps> = ({ plan, container, visualElementRef, activeTab, onPdfRenderConfigChange }) => {
    const [isPrintingLayout, setIsPrintingLayout] = useState(false);
    const [isPrintingSteps, setIsPrintingSteps] = useState(false);

    const handlePrintLayout = async () => {
        if (!visualElementRef.current) {
            alert("Error: Visualization element not found.");
            return;
        }
        if (activeTab !== '3d') {
            alert("Please switch to the 3D Visualization tab to print the layout.");
            return;
        }
        setIsPrintingLayout(true);
        try {
            const canvasOptions = { 
                backgroundColor: '#101123', // Match brand-background
                useCORS: true,
                scale: 2 
            };

            // Render and capture one image for the PDF preserving current rotation
            onPdfRenderConfigChange({ labels: true });
            await new Promise(r => setTimeout(r, 200)); // Wait for re-render
            const canvas = await html2canvas(visualElementRef.current, canvasOptions);

            await generateLayoutPdf(canvas, plan, container);
        } catch (error) {
            console.error("Failed to generate layout PDF:", error);
            alert("An error occurred while generating the layout PDF.");
        } finally {
            onPdfRenderConfigChange(null); // Reset to interactive view
            setIsPrintingLayout(false);
        }
    };

    const handlePrintInstructions = async () => {
        setIsPrintingSteps(true);
        try {
            await generateInstructionsPdf(plan, container);
        } catch (error) {
            console.error("Failed to generate instructions PDF:", error);
            alert("An error occurred while generating the instructions PDF.");
        } finally {
            setIsPrintingSteps(false);
        }
    };

    const buttonClass = "flex items-center justify-center gap-2 w-full text-center p-2 border border-brand-border bg-brand-input hover:bg-brand-surface transition rounded-md text-sm text-brand-text-secondary disabled:opacity-50 disabled:cursor-wait";
    
    const loadingSpinner = <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>;

    const isLayoutButtonDisabled = isPrintingLayout || activeTab !== '3d';

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <button onClick={handlePrintLayout} disabled={isLayoutButtonDisabled} className={buttonClass} title={activeTab !== '3d' ? "Switch to 3D Visualization tab to print layout" : ""}>
                {isPrintingLayout ? loadingSpinner : <PrintIcon className="w-4 h-4" />}
                {isPrintingLayout ? 'Generating...' : 'Print Layout (A3)'}
            </button>
            <button onClick={handlePrintInstructions} disabled={isPrintingSteps} className={buttonClass}>
                {isPrintingSteps ? loadingSpinner : <PrintIcon className="w-4 h-4" />}
                {isPrintingSteps ? 'Generating...' : 'Print Steps (A4)'}
            </button>
        </div>
    );
};

export default PrintButtons;
