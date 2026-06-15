import {
  discoverPairs as fetchDiscoveredPairs,
  getAnalysis as fetchBackendAnalysis,
  getNews as fetchBackendNews
} from './backendService';
import { AnalysisResult, NewsItem, Platform, UserPreferences } from '../types';
import { ScannerCandidate } from '../backend/scanner/ScannerScoringEngine';
import AsyncStorage from '@react-native-async-storage/async-storage';
/**
 * This file serves as a drop-in replacement for the api.ts file,
 * using the local backend implementation instead of making HTTP requests.
 */

/**
 * Get analysis for a specific trading pair and interval
 */
export const getAnalysis = async (
  symbol: string,
  interval: string,
  platform?: Platform
): Promise<AnalysisResult> => {
  try {
    // Get user preferences from local storage or use defaults
    const preferencesJson = await AsyncStorage.getItem('userPreferences');
    const preferences = preferencesJson ? JSON.parse(preferencesJson) : null;
    
    // Call the backend service with the symbol, interval, and preferences
    return await fetchBackendAnalysis(symbol, interval, preferences, platform);
  } catch (error) {
    console.error('Error fetching analysis:', error);
    throw error;
  }
};

export const discoverPairs = async (
  platform: Platform,
  limit = 3
): Promise<ScannerCandidate[]> => {
  try {
    return await fetchDiscoveredPairs(platform, limit);
  } catch (error) {
    console.error('Error discovering pairs:', error);
    throw error;
  }
};

/**
 * Get news for a specific trading pair
 */
export const getNews = async (symbol: string): Promise<NewsItem[]> => {
  try {
    return await fetchBackendNews(symbol);
  } catch (error) {
    console.error('Error fetching news:', error);
    throw error;
  }
};

/**
 * Get user preferences
 */
export const getPreferences = async (): Promise<UserPreferences> => {
  try {
    const preferencesJson = await AsyncStorage.getItem('userPreferences');
    if (!preferencesJson) {
      // Return default preferences if none are stored
      return {
        riskRewardRatio: 2,
        entryStyle: 'auto',
        userMode: 'balanced',
        platform: 'bybit',
        useAtrBasedTpSl: true,
        useSupportResistanceFallback: true
      };
    }
    return JSON.parse(preferencesJson);
  } catch (error) {
    console.error('Error fetching preferences:', error);
    throw error;
  }
};

/**
 * Save user preferences
 */
export const savePreferences = async (preferences: UserPreferences): Promise<UserPreferences> => {
  try {
    await AsyncStorage.setItem('userPreferences', JSON.stringify(preferences));
    return preferences;
  } catch (error) {
    console.error('Error saving preferences:', error);
    throw error;
  }
};

// Export all functions to match the original API interface
export { getAnalysis as fetchAnalysis, getNews as fetchNews };
