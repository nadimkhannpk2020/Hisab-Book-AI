import {
  askFinancialAssistantAI,
  fetchSmartInsightsAI,
  parseVoiceCommandAI,
  scanBillDocumentsAI,
} from '../../services/aiClient';

export interface AIModuleCapabilities {
  voiceAssistant: boolean;
  billScanner: boolean;
  financialAdvisor: boolean;
  smartInsights: boolean;
  apiVersion: 'v1';
}

/**
 * Dedicated AI Module facade encapsulating Voice Assistant, Multimodal Bill OCR,
 * Financial Advisor Q&A, and Smart Insights. Decouples UI views from transport
 * details and keeps future model/provider upgrades isolated to one module.
 */
export const AIModuleService = {
  getCapabilities(): AIModuleCapabilities {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    return {
      voiceAssistant: online,
      billScanner: online,
      financialAdvisor: online,
      smartInsights: online,
      apiVersion: 'v1',
    };
  },

  parseVoiceCommand: parseVoiceCommandAI,
  scanBillDocuments: scanBillDocumentsAI,
  askFinancialAssistant: askFinancialAssistantAI,
  fetchSmartInsights: fetchSmartInsightsAI,
};
