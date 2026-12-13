import {createPortal} from 'react-dom';
import React, { useEffect } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
}) => {
  const ref=React.useRef<HTMLDivElement>(null);
  const close=React.useRef(onClose);
  close.current=onClose;
  useEffect(()=>{
    if(!isOpen) return;
    const previous=document.activeElement;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const controls=()=>Array.from(ref.current!.querySelectorAll<HTMLElement>('button,input,textarea,select,a[href],[tabindex="0"]')).filter(el=>!el.matches(':disabled') && el.getClientRects().length);
    controls()[0]?.focus();
    function key(e:KeyboardEvent){
      if(e.key==='Escape') close.current();
      if(e.key!=='Tab') return;
      const items=controls();
      const index=items.indexOf(document.activeElement as HTMLElement);
      if(index<0 || (e.shiftKey?index===0:index===items.length-1)){
        e.preventDefault();
        items[e.shiftKey?items.length-1:0]?.focus();
      }
    }
    window.addEventListener('keydown',key);
    return ()=>{
      document.body.style.overflow=overflow;
      window.removeEventListener('keydown',key);
      if(previous instanceof HTMLElement) previous.focus();
    };
  },[isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" 
        onClick={onClose} 
      />

      {/* Modal Dialog */}
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={clsx(
          'relative w-full max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-10 animate-scaleIn overflow-hidden',
          {
            'max-w-md': size === 'sm',
            'max-w-lg': size === 'md',
            'max-w-2xl': size === 'lg',
            'max-w-4xl': size === 'xl',
          }
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <button aria-label="Close" title="Close"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  ,document.body);
};

export default Modal;
