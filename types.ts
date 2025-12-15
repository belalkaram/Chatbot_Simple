export interface Message {
  id: string;
  text: string;
  sender: 'User' | 'AI' | string;
  timestamp: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export interface ServerToClientEvents {
  chatMessage: (message: Message) => void;
  history: (messages: Message[]) => void;
  conversations: (conversations: ConversationSummary[]) => void;
  conversationDeleted: (id: string) => void;
  currentConversation: (id: string) => void;
}

export interface ClientToServerEvents {
  chatMessage: (message: Omit<Message, 'timestamp'>) => void;
  createConversation: () => void;
  deleteConversation: (id: string) => void;
  loadConversation: (id: string) => void;
}
