import { FBPage, FacebookUser } from "../types";

declare global {
  interface Window {
    FB: any;
  }
}

export const initFacebook = (appId: string) => {
  if (window.FB) {
    window.FB.init({
      appId: appId,
      cookie: true,
      xfbml: false,
      version: 'v18.0'
    });
  }
};

const MOCK_USER: FacebookUser = {
    id: 'mock-user-123',
    name: 'مستخدم تجريبي (Mock)',
    pages: [
        { id: 'mock-page-1', name: 'صفحة تجريبية', access_token: 'mock_token', category: 'Education' }
    ]
};

export const loginToFacebook = (): Promise<FacebookUser> => {
  return new Promise((resolve, reject) => {
    // 1. Check if SDK is loaded
    if (!window.FB) {
      console.warn("Facebook SDK not loaded. Falling back to Mock.");
      resolve(MOCK_USER);
      return;
    }

    // 2. Security Check: FB Login requires HTTPS or Localhost
    const isSecure = window.location.protocol === 'https:' || 
                     window.location.hostname === 'localhost' || 
                     window.location.hostname === '127.0.0.1';

    if (!isSecure) {
        console.warn("Facebook Login requires HTTPS. Falling back to Mock.");
        resolve(MOCK_USER);
        return;
    }

    // 3. Attempt Login with Error Handling
    try {
        window.FB.login((response: any) => {
            if (response.authResponse) {
                // 1. Get User Info
                window.FB.api('/me', { fields: 'name,id' }, (userInfo: any) => {
                    if (!userInfo || userInfo.error) {
                        console.error("User Info Error:", userInfo?.error);
                        resolve(MOCK_USER);
                        return;
                    }

                    // 2. Get User Accounts (Pages)
                    window.FB.api('/me/accounts', { fields: 'name,id,access_token,category' }, (pagesResponse: any) => {
                        if (!pagesResponse || pagesResponse.error) {
                            console.error("Pages Error:", pagesResponse?.error);
                            // Return valid user with empty pages if pages fetch fails
                            resolve({
                                id: userInfo.id,
                                name: userInfo.name,
                                pages: []
                            });
                            return;
                        }

                        const pages: FBPage[] = (pagesResponse.data || []).map((p: any) => ({
                            id: p.id,
                            name: p.name,
                            access_token: p.access_token,
                            category: p.category
                        }));

                        resolve({
                            id: userInfo.id,
                            name: userInfo.name,
                            pages
                        });
                    });
                });
            } else {
                reject("User cancelled login or did not fully authorize.");
            }
        }, { 
            scope: 'pages_show_list,pages_manage_posts,pages_read_engagement' 
        });
    } catch (error) {
        console.error("FB.login Exception:", error);
        // This handles "FB.login called before FB.init" and "http pages" errors
        resolve(MOCK_USER);
    }
  });
};

export const publishToFacebook = async (page: FBPage, content: string, imageUrl?: string): Promise<boolean> => {
    // Check for Mock Token
    if (page.access_token === 'mock_token') {
        console.log("Mock Publishing...", { page: page.name, content });
        return new Promise(resolve => setTimeout(() => resolve(true), 1500));
    }

    return new Promise((resolve) => {
        if (!window.FB) {
            console.error("FB SDK not loaded");
            resolve(false);
            return;
        }

        const params: any = {
            message: content,
            access_token: page.access_token
        };

        window.FB.api(
            `/${page.id}/feed`,
            "POST",
            params,
            function (response: any) {
                if (!response || response.error) {
                    console.error("Publishing failed:", response.error);
                    alert(`فشل النشر: ${response.error.message}`);
                    resolve(false);
                } else {
                    console.log("Published successfully:", response);
                    resolve(true);
                }
            }
        );
    });
}