import axios from "axios";
import { NewsItem } from "../../types";

export class FundamentalAnalysis {
  private apiKey: string;
  private baseUrl: string;
  private newBaseUrl: string = "https://cryptopanic.com/news/"

  constructor(apiKey: string) {
    this.apiKey = apiKey;
    this.baseUrl = `https://cryptopanic.com/api/v1/posts/?auth_token=${this.apiKey}`

  }

  async fetchNews(symbol: string): Promise<NewsItem[]> {
    try {
      symbol = symbol.replace("USDT","").replace("USDC", "").toLowerCase();
      const url = `${this.baseUrl}&currencies=${symbol.toLowerCase().replace("usdt","")}&public=true`;
  
      const res = await axios.get(url);
      const json = await res.data;
      return json?.results
        ?.sort((a: any, b: any) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime())
        ?.slice(0, 5)
        ?.map((post: any) => ({
          headline: post.title,
          description: post.description,
          publishedTime: post.published_at,
          url: `${this.newBaseUrl}${post.slug}`,
          source: "CryptoPanic",
        }));
    } catch (error) {
      return []
    }
  }
}