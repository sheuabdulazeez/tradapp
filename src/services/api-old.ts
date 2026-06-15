import axios from 'axios';
import { AnalysisResult, NewsItem, UserPreferences } from '../types';

// Base URL for the API - replace with actual API URL in production
const API_BASE_URL = 'https://api.example.com';

// Create axios instance with base configuration
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Get analysis for a specific trading pair and interval
 */
export const getAnalysis = async (symbol: string, interval: string): Promise<AnalysisResult> => {
  try {
    const response = await apiClient.get(`/analyze?symbol=${symbol}&interval=${interval}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching analysis:', error);
    throw error;
  }
};

/**
 * Get news for a specific trading pair
 */
export const getNews = async (symbol: string): Promise<NewsItem[]> => {
  try {
    const response = await apiClient.get(`/news?symbol=${symbol}`);
    return response.data;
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
    const response = await apiClient.get('/preferences');
    return response.data;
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
    const response = await apiClient.post('/preferences', preferences);
    return response.data;
  } catch (error) {
    console.error('Error saving preferences:', error);
    throw error;
  }
};