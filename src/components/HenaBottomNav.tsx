import React from 'react';
import { Calendar, BookOpen, HeartPulse, MessageCircle, Moon } from 'lucide-react';
import { HenaTab } from '../types';

interface HenaBottomNavProps {
  currentTab: HenaTab;
  onTabChange: (tab: HenaTab) => void;
}

export const HenaBottomNav: React.FC<HenaBottomNavProps> = ({
  currentTab,
  onTabChange
}) => {
  const tabs = [
    { id: 'SOT' as HenaTab, label: 'Sot', icon: Moon },
    { id: 'HENA_AI' as HenaTab, label: 'Hëna AI', icon: MessageCircle },
    { id: 'KALENDARI' as HenaTab, label: 'Kalendari', icon: Calendar },
    { id: 'DITARI' as HenaTab, label: 'Ditari', icon: BookOpen },
    { id: 'KESHILLA' as HenaTab, label: 'Këshilla', icon: HeartPulse }
  ];

  return (
    <nav aria-label="Faqet" className="fixed bottom-0 left-0 right-0 z-40 bg-panel border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-xl mx-auto px-2 flex">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 pt-2.5 pb-2 flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                isActive ? 'text-rose-soft font-bold' : 'text-muted hover:text-white'
              }`}
            >
              <Icon aria-hidden="true" className="w-5 h-5" />
              <span className="text-2xs leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
