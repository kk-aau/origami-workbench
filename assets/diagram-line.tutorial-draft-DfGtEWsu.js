var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 1,
  "draft": {
    "id": "5f902cf8-f656-4484-bf87-0a40c1bb201c",
    "title": "折序绘图：画一条对角谷折线",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-line-tool",
        "id": "67c84f72-ab7c-49e2-8468-c0b5f38f0e0c",
        "name": "点击绘图工具栏的「线段」",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "200492c2-3a36-49e2-bf59-936e8ae9a851",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "93ce89a4-3bce-42a5-9fab-39d416e11cb6"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.2,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step",
            "group": "6600aa12-bd07-4055-8cdb-427cece25109"
          },
          {
            "id": "22a9c131-d1ad-4c7c-a872-792a63d0a669",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "93ce89a4-3bce-42a5-9fab-39d416e11cb6"
            ],
            "config": {
              "title": "",
              "body": "先点「线段」启用两点画线。此练习使用谷线。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step",
            "group": "6600aa12-bd07-4055-8cdb-427cece25109"
          },
          {
            "id": "94acc467-fec3-49dd-a4d5-e5a5bcc80e5f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "93ce89a4-3bce-42a5-9fab-39d416e11cb6"
            ],
            "config": {
              "gesture": "click",
              "duration": 1500,
              "hold": 200,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step",
            "group": "6600aa12-bd07-4055-8cdb-427cece25109"
          },
          {
            "id": "72db706b-4c8b-45ff-a547-fb4c5c15dd82",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "93ce89a4-3bce-42a5-9fab-39d416e11cb6"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击指定目标",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step",
            "group": "6600aa12-bd07-4055-8cdb-427cece25109"
          },
          {
            "id": "cea26b75-a822-4f05-b7e3-14a232169439",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "72db706b-4c8b-45ff-a547-fb4c5c15dd82",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step",
            "group": "6600aa12-bd07-4055-8cdb-427cece25109"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "72db706b-4c8b-45ff-a547-fb4c5c15dd82"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "cad57ac2-25e2-4116-a27f-692c8ae873f4",
        "name": "点击纸张左上角起笔",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "8e5a1e54-99fe-4a7b-b8be-0d22e41194ed",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "3523593e-a584-47f5-bcad-60a48de46118"
            ],
            "config": {
              "gesture": "click",
              "duration": 1500,
              "hold": 200,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "eccc0d3d-3a0e-483c-b1e7-af90d54f6ed7",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "3523593e-a584-47f5-bcad-60a48de46118"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 2.5,
              "dash": false,
              "fill": false,
              "fillColor": "#00a69b",
              "fillOpacity": 0.2,
              "animation": "none",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6b7cd988-3e18-448b-978e-552eea0096a5",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "在高亮的左上纸角单击一次，确定起点。点错时，在主图上右击取消后重试。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e423a378-e647-4acc-beba-ceb942fc035b",
            "label": "折序线段起笔检测",
            "enabled": true,
            "type": "core.diagramLineStart",
            "version": 1,
            "targetIds": [
              "3523593e-a584-47f5-bcad-60a48de46118"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请使用线段工具在指定顶点起笔；起笔位置有误可右击取消。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0cd98af0-a208-4066-8ae8-3520b5cb93a8",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "e423a378-e647-4acc-beba-ceb942fc035b"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-main",
        "id": "adf77f57-3b73-4831-8861-3527cfc0a5c5",
        "name": "点击右下角，画成对角谷折线",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "49a43729-2c0c-4293-b93b-e074a7eac592",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "3523593e-a584-47f5-bcad-60a48de46118",
              "78a13279-e15f-4c9f-8e5c-0572df5898e3"
            ],
            "config": {
              "gesture": "click",
              "duration": 1500,
              "hold": 200,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8f8cc65a-93d8-4d3f-a3ad-3a196c5ce626",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "78a13279-e15f-4c9f-8e5c-0572df5898e3"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 2.5,
              "dash": false,
              "fill": false,
              "fillColor": "#00a69b",
              "fillOpacity": 0.2,
              "animation": "none",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "41f93a0a-509a-4642-b7cb-f419ffb9cc60",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "沿示范方向移动到右下纸角，再单击一次。两个纸角决定对角线，谷线画入本步后才算完成。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d43206cb-57a9-40bf-a71c-acef22638208",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "3523593e-a584-47f5-bcad-60a48de46118",
              "78a13279-e15f-4c9f-8e5c-0572df5898e3"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请从指定起点向终点画出所需线型。画错时可撤销重画。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1788cc5a-2b7b-42ca-b94a-3dd2bb23d0a8",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "d43206cb-57a9-40bf-a71c-acef22638208"
          }
        }
      }
    ],
    "targets": [
      {
        "id": "93ce89a4-3bce-42a5-9fab-39d416e11cb6",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-line-tool",
        "phase": "main",
        "locator": {
          "anchor": "diagram.tool.line",
          "windowId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd"
        }
      },
      {
        "id": "3523593e-a584-47f5-bcad-60a48de46118",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "sourceIds": [
            "03236f80-4781-4186-b6df-ce25795dd4d9",
            "97f799d5-b762-4919-b36f-fd3cdf2e6967"
          ],
          "position": "0,0"
        }
      },
      {
        "id": "78a13279-e15f-4c9f-8e5c-0572df5898e3",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "businessStepId": "cc9376f4-186e-44fc-acbe-c91948f59bdb",
        "stateId": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "phase": "main",
        "viewportId": "diagram-main",
        "workspaceId": "diagram",
        "kind": "point",
        "locator": {
          "sourceIds": [
            "07b01110-d799-4685-90a5-74ba1920c37f",
            "d51d9b05-1cb3-47d0-9bc1-e7a406adc406"
          ],
          "position": "100000000,100000000"
        }
      }
    ],
    "names": {
      "93ce89a4-3bce-42a5-9fab-39d416e11cb6": "线段",
      "3523593e-a584-47f5-bcad-60a48de46118": "左上纸角",
      "78a13279-e15f-4c9f-8e5c-0572df5898e3": "右下纸角"
    },
    "workspaceDependencies": []
  }
}`;export{e as default};