import React from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Linking,
  Alert,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { NewsItem } from "../../src/types";
import { useAnalysis } from "../../src/context/AnalysisContext";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

const NewsFeedScreen = () => {
  const router = useRouter();
  const { getAnalysisNews,  symbol } = useAnalysis();
  const news = getAnalysisNews()


  const openArticle = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert("Error", `Cannot open URL: ${url}`);
      }
    } catch (error) {
      Alert.alert("Error", "An error occurred while opening the article");
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  const renderNewsItem = ({ item }: { item: NewsItem }) => (
    <TouchableOpacity
      style={styles.newsCard}
      onPress={() => openArticle(item.url)}
      activeOpacity={0.7}
    >
      <Text style={styles.headline}>{item.headline}</Text>
      <View style={styles.newsFooter}>
        {item.source && <Text style={styles.source}>{item.source}</Text>}
        <Text style={styles.publishedTime}>
          {formatDate(item.publishedTime)}
        </Text>
      </View>
      <MaterialIcons
        name="open-in-new"
        size={16}
        color="#0066cc"
        style={styles.linkIcon}
      />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.screenHeader}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={22} color="#17212B" />
        </TouchableOpacity>
        <View>
          <Text style={styles.screenTitle}>Market news</Text>
          <Text style={styles.screenSubtitle}>{symbol} context</Text>
        </View>
      </View>
      { news.length > 0 ? (
        <FlatList
          data={news}
          renderItem={renderNewsItem}
          keyExtractor={(item, index) => `${item.headline}-${index}`}
          contentContainerStyle={styles.newsList}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="feed" size={64} color="#BDBDBD" />
          <Text style={styles.emptyText}>
            No news available for {symbol} at the moment.
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  screenHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  screenTitle: {
    fontSize: 20,
    color: "#17212B",
    fontWeight: "800",
  },
  screenSubtitle: {
    fontSize: 12,
    color: "#71808E",
    marginTop: 2,
  },
  header: {
    padding: 16,
    backgroundColor: "#0066cc",
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
  },
  subtitle: {
    fontSize: 14,
    color: "#e0e0e0",
    marginTop: 4,
  },
  newsList: {
    padding: 16,
  },
  newsCard: {
    backgroundColor: "#fff",
    borderRadius: 8,
    marginBottom: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    position: "relative",
  },
  headline: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
    lineHeight: 22,
  },
  newsFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  source: {
    fontSize: 13,
    color: "#666",
    fontWeight: "500",
  },
  publishedTime: {
    fontSize: 12,
    color: "#999",
  },
  linkIcon: {
    position: "absolute",
    top: 16,
    right: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#666",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: "#F44336",
    textAlign: "center",
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: "#0066cc",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 4,
  },
  retryButtonText: {
    color: "#fff",
    fontWeight: "bold",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
  },
});

export default NewsFeedScreen;
