import React, { createContext, useContext, useState, ReactNode } from 'react';
import { AnalysisResult, NewsItem, Platform } from '../types';

type AnalysisContextType = {
  currentAnalysis: AnalysisResult | null;
  symbol: string;
  interval: string;
  platform: Platform;
  setCurrentAnalysis: (analysis: AnalysisResult | null) => void;
  setSymbol: (symbol: string) => void;
  setInterval: (interval: string) => void;
  setPlatform: (platform: Platform) => void;
  getAnalysisNews: () => NewsItem[];
};

const AnalysisContext = createContext<AnalysisContextType | undefined>(undefined);

export const useAnalysis = () => {
  const context = useContext(AnalysisContext);
  if (context === undefined) {
    throw new Error('useAnalysis must be used within an AnalysisProvider');
  }
  return context;
};

type AnalysisProviderProps = {
  children: ReactNode;
};

export const AnalysisProvider = ({ children }: AnalysisProviderProps) => {
  const [currentAnalysis, setCurrentAnalysis] = useState<AnalysisResult | null>(null);
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [interval, setInterval] = useState('1h');
  const [platform, setPlatform] = useState<Platform>('bybit');


  const getAnalysisNews = () => {
    return currentAnalysis?.news || [];
  };

  const value = {
    currentAnalysis,
    symbol,
    interval,
    platform,
    setCurrentAnalysis,
    setSymbol,
    setInterval,
    setPlatform,
    getAnalysisNews
  };

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  );
};
