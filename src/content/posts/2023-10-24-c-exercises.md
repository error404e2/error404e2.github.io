---
title: "c语言课堂和课下写的一些习题"
description: "这是安予在c语言课上与课下写的一些题目~"
pubDate: 2023-10-24
category: "C"
tags: ["大学作业"]
---

这是安予在c语言课上与课下写的一些题目~

### 如果我要将A和B的值交换，具体改怎么做呢？

思路：  
[![28ef14f3128c808035e6ed666f9f91c0abf6a7f16bf89fd0.jpeg](https://img.picgo.net/2023/11/02/28ef14f3128c808035e6ed666f9f91c0abf6a7f16bf89fd0.jpeg)](https://www.picgo.net/image/%E6%B5%81%E7%A8%8B%E5%9B%BE.FUxEM)  
代码：  
[![6e344ae94a8cbfdc2385127bfa43f006a1e1afb60335dfd9.png](https://img.picgo.net/2023/11/02/6e344ae94a8cbfdc2385127bfa43f006a1e1afb60335dfd9.png)](https://www.picgo.net/image/FbULw)

### 如果要计算一个数的阶乘，该怎么运用while或者for语句写呢？

[![0967108394e0d9a3d7008b121fd3d76dff7dad1108251bfa.png](https://img.picgo.net/2023/11/06/0967108394e0d9a3d7008b121fd3d76dff7dad1108251bfa.png)](https://www.picgo.net/image/FFQ7c)

### 如果要判断一个正整数的位数，怎么使用循环语句来写？

[![51c7181368a192b0db11620c545382d04f6a90471108a7c9.png](https://img.picgo.net/2023/11/06/51c7181368a192b0db11620c545382d04f6a90471108a7c9.png)](https://www.picgo.net/image/FFGRM)

### 在一个1-n的整数中，判断那些是素数，并且求和

[![c5841a90af753bd0806ba2f8dfe0e673568fa676e66cdd94.png](https://img.picgo.net/2023/11/10/c5841a90af753bd0806ba2f8dfe0e673568fa676e66cdd94.png)](https://www.picgo.net/image/Om0iG)

### 输入一个分式，判断最简分式

[![5dde3b891d0db02f763f622e575712cba34e4c7e67defe64.png](https://img.picgo.net/2023/11/10/5dde3b891d0db02f763f622e575712cba34e4c7e67defe64.png)](https://www.picgo.net/image/OmN76)

### 输入一个整数，输出它的拼音

```c
#include <stdio.h>
int main(void){
    int a;
    int i=0;
    int x=1;
    int t;
    int y;
    printf("输入一个整数：");
    scanf("%d",&a);
    t=a;
    while(a>0){
        a/=10;
        i++;
    }
    while(i>1){
        x*=10;
        i--;
    }
    for(;t>0;){
        y=t/x;
        t%=x;
        x/=10;
        switch(y){
            case 0:printf("ling ");break;
            case 1:printf("yi ");break;
            case 2:printf("er ");break;
            case 3:printf("san ");break;
            case 4:printf("si ");break;
            case 5:printf("wu ");break;
            case 6:printf("liu ");break;
            case 7:printf("qi ");break;
            case 8:printf("ba ");break;
            case 9:printf("jiu ");break;
        }
    }
}
```

### 数组倒序

```c
#include <stdio.h> //数组倒序
double x1(double a[],int x){
    int i;
    for(i=x;i>0;i--){
        printf("%lf   ",a[i]);
    }
}

int main(void){
    double a[10]={1.0,4.0,2.0,6.0,8.0,2.0,6.0,4.0,2.0,9.0};
    int x=sizeof(a)/sizeof(a[0]);
    printf("%d\n",x);
    x1(a,x);
}
```

### 数组相加

```c
#include <stdio.h> //数组相加
int sum(int a[],int b[],int min){
    int i;
    int c[min];
    for(i=0;i<min;i++){
        c[i]=a[i]+b[i];
        printf("%d   ",c[i]);
    }
}
int main(void){
    int a[]={1,5,2,7,3,8,3,8};
    int b[]={1,5,3,7,1,5,2,9};
    int min=sizeof(a)/sizeof(a[0]);
    printf("%d\n",min);
    sum(a,b,min);
}
```

### 数组翻倍

```c
#include <stdio.h>//数组翻倍
int main(void){
    int a[3][5]={
                {3,12,3,1,4},
                {4,6,1,7,3},
                {3,4,2,5,7}
                };
    int b[3][5];
    int x,i;
    for(i=0;i<3;i++){
        for(x=0;x<5;x++){
            printf("%d   ",a[i][x]);
            b[i][x]=2*a[i][x];
            printf("%d   ",b[i][x]);
        }
    }
}
```

### 编写一个函数 接受两个指向字符串的指针 如果第二个字符串包含第一个 则返回第一个字符串开始的地址

```c
#include <stdio.h>
int string_in(char *x,char*y){
    int i=0;
    for(i=0;*x+i!='\0';i++){
        if(*x+i==*y+i){
            printf("%d",i);
            break;
        }
    }
    printf("%c",x[i]);
    char *a=&x[i];
    printf("%p",a);
}
int main(void){
    char *x="hats";
    char *y="at";
    string_in(x,y);
}
```
